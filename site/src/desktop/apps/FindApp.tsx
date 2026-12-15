import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { buildStaticIndex, ensureRemoteIndex, searchPalette } from '../../lib/search';
import type { MatchRange, SearchDomain, SearchItem } from '../../lib/search';
import { Icon } from '../os/icons';
import { useWindows } from '../os/WindowManager';
import '../styles/find.css';

const LISTBOX_ID = 'find-results-listbox';
/** Keep in sync with StartMenu's Find entry, which dispatches this event. */
export const FIND_FOCUS_EVENT = 'nsdc:find-focus';

const KIND_FALLBACK: Record<SearchDomain, string> = {
  pages: 'PAGE',
  events: 'EVENT',
  projects: 'PROJECT',
  people: 'PERSON',
  media: 'ALBUM',
};

function optionId(index: number): string {
  return `find-result-${index}`;
}

function HighlightedLabel({ text, ranges }: { text: string; ranges: MatchRange[] }) {
  if (ranges.length === 0) return <>{text}</>;
  const parts: Array<{ key: string; text: string; hit: boolean }> = [];
  let cursor = 0;
  ranges.forEach((range, index) => {
    const start = Math.max(0, Math.min(range.start, text.length));
    const end = Math.max(start, Math.min(range.end, text.length));
    if (start > cursor) {
      parts.push({ key: `plain-${index}`, text: text.slice(cursor, start), hit: false });
    }
    if (end > start) {
      parts.push({ key: `hit-${index}`, text: text.slice(start, end), hit: true });
    }
    cursor = end;
  });
  if (cursor < text.length) {
    parts.push({ key: 'tail', text: text.slice(cursor), hit: false });
  }
  return (
    <>
      {parts.map((part) =>
        part.hit ? (
          <mark key={part.key} className="find-app__hit">
            {part.text}
          </mark>
        ) : (
          <span key={part.key}>{part.text}</span>
        ),
      )}
    </>
  );
}

export default function FindApp({ windowId }: { windowId: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    closeWindow,
    activeId: activeWindowId,
    windows,
  } = useWindows();
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const remoteRequestedRef = useRef(false);
  const mountedRef = useRef(true);
  const registered = Array.isArray(windows) && windows.some((win) => win.id === windowId);
  // Standalone renders (tests/previews) have no registered window record; they
  // still behave as the active Find window.
  const isActive =
    activeWindowId === windowId || (activeWindowId == null && !registered);

  const [query, setQuery] = useState('');
  const [remoteItems, setRemoteItems] = useState<SearchItem[]>([]);
  const [remoteState, setRemoteState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [active, setActive] = useState(0);

  const staticItems = useMemo(() => buildStaticIndex(), []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Focus on mount even before activeId has settled to this window, then once
  // more on the next task if the parent Window's own focus effect moved focus.
  useEffect(() => {
    inputRef.current?.focus();
    const timer = window.setTimeout(() => {
      if (rootRef.current && !rootRef.current.contains(document.activeElement)) {
        inputRef.current?.focus();
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Focus the input whenever this window becomes active (restore from
  // minimize, taskbar click, relaunch). The timeout follows the parent
  // Window's own focus effect, which otherwise lands on the window section.
  useEffect(() => {
    if (!isActive) return;
    inputRef.current?.focus();
    const timer = window.setTimeout(() => {
      if (
        isActive &&
        rootRef.current &&
        !rootRef.current.contains(document.activeElement)
      ) {
        inputRef.current?.focus();
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isActive]);

  // Relaunching Find from Start while it is already active does not change
  // activeId, so StartMenu dispatches this lightweight focus request instead.
  useEffect(() => {
    if (!isActive) return;
    const onReactivate = () => inputRef.current?.focus();
    window.addEventListener(FIND_FOCUS_EVENT, onReactivate);
    return () => window.removeEventListener(FIND_FOCUS_EVENT, onReactivate);
  }, [isActive]);

  // Escape works anywhere while this Find window is active, not only inside
  // the app root; other overlays and modal dialogs keep their own Escape first.
  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (
        event.target instanceof Element &&
        event.target.closest('.start-menu, .calendar-flyout')
      ) {
        return;
      }
      event.preventDefault();
      if (query.length > 0) {
        setQuery('');
        setActive(0);
        inputRef.current?.focus();
      } else {
        closeWindow(windowId);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isActive, closeWindow, query, windowId]);

  const requestRemote = () => {
    if (remoteRequestedRef.current) return;
    remoteRequestedRef.current = true;
    setRemoteState('loading');
    Promise.resolve()
      .then(() => ensureRemoteIndex())
      .then((items) => {
        if (!mountedRef.current) return;
        setRemoteItems(Array.isArray(items) ? items : []);
        setRemoteState('ready');
      })
      .catch(() => {
        if (!mountedRef.current) return;
        setRemoteState('error');
      });
  };

  const groups = useMemo(
    () => searchPalette(query, staticItems, remoteItems),
    [query, staticItems, remoteItems],
  );
  const flat = useMemo(() => groups.flatMap((group) => group.results), [groups]);
  const total = flat.length;
  const activeIndex = total === 0 ? 0 : Math.min(active, total - 1);
  const activeResult = total > 0 ? flat[activeIndex] : null;
  const activeId = activeResult ? optionId(activeIndex) : undefined;

  useEffect(() => {
    if (total > 0 && active !== activeIndex) setActive(activeIndex);
  }, [active, activeIndex, total]);

  useEffect(() => {
    if (!activeId) return;
    document.getElementById(activeId)?.scrollIntoView?.({ block: 'nearest' });
  }, [activeId]);

  const openResult = (href: string) => {
    // Close Find directly (not closeAndSync) BEFORE navigating: closeAndSync
    // would push '/' when Find is the active route-less window, racing the
    // request to open the selected result.
    closeWindow(windowId);
    const hashIndex = href.indexOf('#');
    const beforeHash = hashIndex === -1 ? href : href.slice(0, hashIndex);
    const targetHash = hashIndex === -1 ? '' : href.slice(hashIndex);
    const queryIndex = beforeHash.indexOf('?');
    const targetPathname =
      (queryIndex === -1 ? beforeHash : beforeHash.slice(0, queryIndex)) || '/';
    if (location.pathname !== targetPathname || location.hash !== targetHash) {
      navigate(href);
    }
  };

  const onInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (total === 0) return;
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      setActive((index) => (Math.min(index, total - 1) + delta + total) % total);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActive(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setActive(Math.max(0, total - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (activeResult) openResult(activeResult.item.href);
    }
  };

  const trimmedQuery = query.trim();
  const resultText =
    total === 0
      ? trimmedQuery.length === 0
        ? 'No results.'
        : `No results for ${trimmedQuery}.`
      : `${total} ${total === 1 ? 'result' : 'results'} found.${
          activeResult ? ` ${activeResult.item.label} selected.` : ''
        }`;
  const statusText =
    remoteState === 'loading'
      ? `Loading events, projects, people and archive. ${resultText}`
      : resultText;

  let runningIndex = -1;

  return (
    <div className="find-app" ref={rootRef}>
      <div className="find-app__search">
        <Icon name="search" size={16} />
        <input
          ref={inputRef}
          id="find-query"
          type="text"
          role="combobox"
          className="input98 find-app__input"
          aria-label="Search all files"
          aria-expanded={total > 0}
          aria-controls={total > 0 ? LISTBOX_ID : undefined}
          aria-activedescendant={activeId}
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          placeholder="Search pages, events, projects, people, archive…"
          value={query}
          onFocus={requestRemote}
          onChange={(event) => {
            const value = event.target.value;
            setQuery(value);
            setActive(0);
            if (value.trim().length > 0) requestRemote();
          }}
          onKeyDown={onInputKeyDown}
        />
      </div>

      {remoteState === 'loading' && (
        <p className="find-app__notice">Indexing events, projects, people and archive…</p>
      )}
      {remoteState === 'error' && (
        <p className="find-app__notice find-app__notice--error" role="alert">
          Events, projects, people and archive could not be loaded. Page results are still
          available.
        </p>
      )}

      <div className="find-app__results">
        {total === 0 ? (
          <div className="find-app__empty">
            <p>
              {trimmedQuery.length === 0
                ? 'Type to search pages, events, projects, people and archive.'
                : `No results for "${trimmedQuery}".`}
            </p>
            {trimmedQuery.length > 0 && (
              <p className="find-app__empty-hint">
                Try a page, event, project, person or archive item.
              </p>
            )}
          </div>
        ) : (
          <div id={LISTBOX_ID} role="listbox" aria-label="Search results">
            {groups.map((group) => (
              <div
                key={group.domain}
                className="find-app__group"
                role="group"
                aria-label={`${group.heading}, ${group.total} ${
                  group.total === 1 ? 'result' : 'results'
                }`}
              >
                <div className="find-app__group-heading" aria-hidden="true">
                  <span>{group.heading}</span>
                  <span>
                    {group.total > group.results.length
                      ? `${group.results.length} / ${group.total}`
                      : group.total}
                  </span>
                </div>
                {group.results.map((result) => {
                  runningIndex += 1;
                  const index = runningIndex;
                  const isActive = index === activeIndex;
                  const kind = result.item.kind ?? KIND_FALLBACK[group.domain];
                  return (
                    <button
                      key={result.item.id}
                      type="button"
                      id={optionId(index)}
                      role="option"
                      aria-selected={isActive}
                      aria-label={`${kind}: ${result.item.label} — ${result.item.sublabel}`}
                      tabIndex={-1}
                      className={`find-app__result${isActive ? ' find-app__result--active' : ''}`}
                      onPointerEnter={() => setActive(index)}
                      onClick={() => openResult(result.item.href)}
                    >
                      <span className="find-app__badge">{kind}</span>
                      <span className="find-app__result-text">
                        <span className="find-app__result-label">
                          <HighlightedLabel text={result.item.label} ranges={result.labelRanges} />
                        </span>
                        <span className="find-app__result-sub">
                          <HighlightedLabel text={result.item.sublabel} ranges={result.subRanges} />
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="find-app__footer">
        <span className="find-app__status" role="status" aria-live="polite" aria-atomic="true">
          {statusText}
        </span>
        <span className="find-app__hint" aria-hidden="true">
          ↑↓ Select · Enter Open · Esc {query.length > 0 ? 'Clear' : 'Close'}
        </span>
      </div>
    </div>
  );
}
