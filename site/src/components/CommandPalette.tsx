/**
 * ⌘K command palette — keyboard-first search overlay for the NSDC site.
 *
 * Opens on Cmd+K (macOS) / Ctrl+K, on the `nsdc:open-palette` DOM event, and
 * closes on Escape, backdrop click, or the `nsdc:close-palette` DOM event.
 * Self-contained: the orchestrator only mounts `<CommandPalette />`.
 *
 * Overlay, focus-return, scroll-lock and Tab-trap conventions mirror
 * FullscreenMenu; motion is a 200ms fade + 6px y-translate on `ease-expo`
 * (the global reduced-motion rule collapses it to instant).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CLOSE_PALETTE_EVENT,
  OPEN_PALETTE_EVENT,
  buildStaticIndex,
  ensureRemoteIndex,
  searchPalette,
} from '../lib/search';
import type { MatchRange, SearchDomain, SearchItem } from '../lib/search';
import { dispatchShip, secretLineFor } from '../lib/easter-eggs';
import { useFocusTrap } from '../lib/focus-trap';

/** Keep the exit timer in sync with the `duration-200` transition below. */
const EXIT_MS = 200;
const LISTBOX_ID = 'nsdc-palette-listbox';
const INSTRUCTIONS_ID = 'nsdc-palette-instructions';
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Badge shown when an item does not carry its own kind. */
const KIND_FALLBACK: Record<SearchDomain, string> = {
  pages: 'PAGE',
  events: 'EVENT',
  projects: 'PROJECT',
  people: 'PERSON',
  media: 'ALBUM',
};

function optionId(index: number): string {
  return `nsdc-palette-option-${index}`;
}

/** OS detection (evaluated once per mount): macOS → ⌘K, otherwise Ctrl K. */
function isMacOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const platform = nav.userAgentData?.platform ?? nav.platform ?? '';
  if (/mac/i.test(platform)) return true;
  return /mac/i.test(nav.userAgent ?? '');
}

function HighlightedLabel({ text, ranges }: { text: string; ranges: MatchRange[] }) {
  if (ranges.length === 0) return <>{text}</>;
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  ranges.forEach((range, i) => {
    const start = Math.max(0, Math.min(range.start, text.length));
    const end = Math.max(start, Math.min(range.end, text.length));
    if (start > cursor) parts.push(<span key={`plain-${i}`}>{text.slice(cursor, start)}</span>);
    if (end > start) {
      parts.push(
        <span key={`hit-${i}`} className="text-seal">
          {text.slice(start, end)}
        </span>,
      );
    }
    cursor = end;
  });
  if (cursor < text.length) parts.push(<span key="tail">{text.slice(cursor)}</span>);
  return <>{parts}</>;
}

export default function CommandPalette() {
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  // `mounted` outlives `open` so the panel can fade out; `entered` drives the
  // directional transition one frame after mount (same pattern as FullscreenMenu).
  const [mounted, setMounted] = useState(false);
  const [entered, setEntered] = useState(false);
  const [query, setQuery] = useState('');
  const [remote, setRemote] = useState<SearchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);

  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const isMac = useMemo(() => isMacOS(), []);
  const toggleHint = isMac ? '⌘K' : 'Ctrl K';

  const closePalette = useCallback(() => setOpen(false), []);

  // Tab wraps inside the panel (shared hook); Escape closes (effect below).
  useFocusTrap(panelRef, open, FOCUSABLE);

  const statics = useMemo(() => buildStaticIndex(), []);
  const groups = useMemo(() => searchPalette(query, statics, remote), [query, statics, remote]);
  const flat = useMemo(() => groups.flatMap((group) => group.results), [groups]);
  const total = flat.length;
  // Egg 2 — exact-match signal line only; normal matching stays untouched.
  const secret = secretLineFor(query);

  // Global open triggers: ⌘K / Ctrl+K toggle plus the orchestrator's DOM events.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    const onOpenEvent = () => setOpen(true);
    const onCloseEvent = () => setOpen(false);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener(OPEN_PALETTE_EVENT, onOpenEvent);
    window.addEventListener(CLOSE_PALETTE_EVENT, onCloseEvent);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(OPEN_PALETTE_EVENT, onOpenEvent);
      window.removeEventListener(CLOSE_PALETTE_EVENT, onCloseEvent);
    };
  }, []);

  // Mount/exit transition.
  useEffect(() => {
    if (open) {
      setMounted(true);
      const frame = requestAnimationFrame(() => setEntered(true));
      return () => cancelAnimationFrame(frame);
    }
    setEntered(false);
    const timer = window.setTimeout(() => setMounted(false), EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [open ]);

  // Per open: remember the trigger, reset state, lazily fetch remote sources
  // (cached in module state; partial failures resolve, total failure rejects),
  // focus the input.
  useEffect(() => {
    if (!open) return;
    prevFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setQuery('');
    setActive(0);
    setLoading(remote.length === 0);
    let cancelled = false;
    ensureRemoteIndex()
      .then((items) => {
        if (cancelled) return;
        setRemote(items);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setRemote([]);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // `remote` is read once per open to avoid a loading flash on cached data.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open ]);

  // Focus only after the panel has actually mounted; the enter frame races
  // with the mount effect and used to leave focus on <body>.
  useEffect(() => {
    if (!open || !mounted) return;
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open, mounted]);

  // Return focus to the trigger — only on a real open → close transition.
  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      return;
    }
    if (!wasOpenRef.current) return;
    wasOpenRef.current = false;
    const prev = prevFocusRef.current;
    if (prev && prev.isConnected) prev.focus();
  }, [open ]);

  // Body scroll lock, restored to whatever it was.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open ]);

  // Escape closes (Tab wrap lives in the shared focus-trap hook above).
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open ]);

  // Keep the active index valid as results change; keep it visible on move.
  useEffect(() => {
    setActive((prev) => Math.min(prev, Math.max(0, total - 1)));
  }, [total ]);

  useEffect(() => {
    if (!open || total === 0) return;
    document.getElementById(optionId(active))?.scrollIntoView({ block: 'nearest' });
  }, [active, open, total ]);

  const go = useCallback(
    (href: string) => {
      setOpen(false);
      navigate(href);
    },
    [navigate],
  );

  const onInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((prev) => (total === 0 ? 0 : (prev + 1) % total));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((prev) => (total === 0 ? 0 : (prev - 1 + total) % total));
    } else if (event.key === 'PageDown') {
      event.preventDefault();
      setActive((prev) => Math.min(Math.max(0, total - 1), prev + 5));
    } else if (event.key === 'PageUp') {
      event.preventDefault();
      setActive((prev) => Math.max(0, prev - 5));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActive(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setActive(Math.max(0, total - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const result = flat[active];
      if (result) go(result.item.href);
    }
  };

  if (!mounted) return null;

  let runningIndex = -1;
  const activeId = total > 0 ? optionId(active) : undefined;
  const countLabel = `${total} ${total === 1 ? 'result' : 'results'}`;

  return (
    <div
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closePalette();
      }}
      className={`fixed inset-0 z-[60] bg-ink/30 transition-opacity duration-200 ease-expo ${
        entered ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className={`mx-auto mt-[12vh] w-[calc(100%-2rem)] max-w-2xl border border-[color:var(--hairline)] bg-paper text-ink transition-[opacity,transform] duration-200 ease-expo ${
          entered ? 'translate-y-0 opacity-100' : 'translate-y-[6px] opacity-0'
        }`}
      >
        <div className="flex items-center gap-3 border-b border-[color:var(--hairline)] px-4">
          <span aria-hidden="true" className="shrink-0 font-mono text-sm text-faint">
            &gt;
          </span>
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-label="Search site"
            aria-expanded={total > 0}
            aria-controls={LISTBOX_ID}
            aria-activedescendant={activeId}
            aria-autocomplete="list"
            aria-keyshortcuts={isMac ? 'meta+k' : 'control+k'}
            aria-describedby={INSTRUCTIONS_ID}
            autoComplete="off"
            spellCheck={false}
            placeholder="Type to search pages, events, projects, people, archive…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onInputKeyDown}
            className="w-full border-0 bg-transparent py-4 font-sans text-base text-ink outline-none placeholder:text-quiet focus-visible:ring-0"
          />
          <kbd className="shrink-0 border border-[color:var(--hairline)] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-quiet">
            ESC
          </kbd>
        </div>

        {secret && (
          <div aria-live="polite" className="border-b border-[color:var(--hairline)] px-4 py-2.5">
            {secret.tappable ? (
              <button
                type="button"
                onClick={() => {
                  dispatchShip();
                  closePalette();
                }}
                className="w-full cursor-pointer appearance-none border-0 bg-transparent p-0 text-left font-mono text-xs uppercase tracking-wide text-quiet transition-colors hover:text-ink"
              >
                {secret.text}
              </button>
            ) : (
              <p className="font-mono text-xs uppercase tracking-wide text-quiet">{secret.text}</p>
            )}
          </div>
        )}

        {loading && remote.length === 0 && (
          <p className="border-b border-[color:var(--hairline)] px-4 py-2 font-mono text-[10px] uppercase tracking-wide text-faint">
            Indexing events, projects, people and archive…
          </p>
        )}

        {total > 0 ? (
          <ul
            role="listbox"
            id={LISTBOX_ID}
            aria-label="Search results, grouped by type"
            className="max-h-[50vh] overflow-y-auto px-2 py-2"
          >
            {groups.map((group) => (
              <li key={group.domain} role="presentation">
                <div
                  aria-hidden="true"
                  className="mono flex items-baseline justify-between gap-3 px-3 pb-1 pt-3 text-quiet"
                >
                  <span>{group.heading}</span>
                  <span className="text-faint">
                    {group.total > group.results.length
                      ? `${String(group.results.length).padStart(2, '0')} / ${String(group.total).padStart(2, '0')}`
                      : String(group.total).padStart(2, '0')}
                  </span>
                </div>
                <ul role="group" aria-label={`${group.heading}, ${group.total} results`}>
                  {group.results.map((result, groupIndex) => {
                    runningIndex += 1;
                    const index = runningIndex;
                    const isActive = index === active;
                    const kind = result.item.kind ?? KIND_FALLBACK[group.domain];
                    return (
                      <li
                        key={result.item.id}
                        id={optionId(index)}
                        role="option"
                        aria-selected={isActive}
                        aria-posinset={groupIndex + 1}
                        aria-setsize={group.results.length}
                        aria-label={`${kind}: ${result.item.label} — ${result.item.sublabel}`}
                        onMouseEnter={() => setActive(index)}
                        onClick={() => go(result.item.href)}
                        className={`relative flex min-h-11 cursor-pointer items-baseline justify-between gap-4 rounded-[2px] px-3 py-2 transition-colors duration-200 ${
                          isActive ? 'bg-ink/5' : 'bg-transparent'
                        }`}
                      >
                        {isActive && (
                          <span aria-hidden="true" className="absolute inset-y-1 left-0 w-[2px] bg-seal" />
                        )}
                        <span className="flex min-w-0 flex-1 items-baseline gap-3">
                          <span
                            aria-hidden="true"
                            className="shrink-0 border border-[color:var(--hairline)] px-1 py-0.5 font-mono text-[9px] uppercase tracking-wide text-faint"
                          >
                            {kind}
                          </span>
                          <span className="min-w-0 truncate font-sans text-[15px] text-ink">
                            <HighlightedLabel text={result.item.label} ranges={result.labelRanges} />
                          </span>
                        </span>
                        <span className="max-w-[48%] shrink-0 truncate text-right font-mono text-[11px] uppercase tracking-wide text-quiet">
                          <HighlightedLabel text={result.item.sublabel} ranges={result.subRanges} />
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-8 font-mono text-sm text-quiet">
            {query.trim().length === 0 ? 'Loading index…' : `No results for "${query}"`}
          </p>
        )}

        <div
          id={INSTRUCTIONS_ID}
          className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[color:var(--hairline)] px-4 py-2.5 font-mono text-[11px] text-quiet"
        >
          <span>
            <span aria-hidden="true">↑↓</span> navigate
          </span>
          <span>
            <span aria-hidden="true">↵</span> open
          </span>
          <span>
            <span aria-hidden="true">esc</span> close
          </span>
          <span>
            <span aria-hidden="true">{toggleHint}</span> to toggle
          </span>
          <span aria-hidden="true" className="ml-auto text-faint">
            {loading ? 'INDEXING…' : ''}
          </span>
        </div>

        <p aria-live="polite" className="sr-only">
          {query.trim().length === 0
            ? loading
              ? 'Loading the search index.'
              : `Type to search. ${countLabel}.`
            : `${countLabel}.${loading ? ' Indexing more results.' : ''}`}
        </p>
      </div>
    </div>
  );
}
