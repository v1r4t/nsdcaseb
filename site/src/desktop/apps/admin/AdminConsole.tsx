import { Suspense, useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import AdminPanelViewport from './AdminPanelViewport';
import { ADMIN_PANELS, ADMIN_TABS } from './tabs';
import type { AdminTabId } from './tabs';
import '../../styles/admin98.css';

const TAB_IDS = ADMIN_TABS.map((t) => t.id);

/**
 * Native 98 Control Panel shell: 98 heading, raised tab strip and status bar.
 * The nine admin panels are lazy-loaded on first visit and rendered inside an
 * isolated shadow root by AdminPanelViewport, replacing the old iframe.
 */
export default function AdminConsole() {
  const [tab, setTab] = useState<AdminTabId>('overview');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const rawId = useId();
  const baseId = `admin-${rawId.replace(/[^a-zA-Z0-9_-]/g, '') || 'console'}`;
  const tabRefs = useRef<Partial<Record<AdminTabId, HTMLButtonElement | null>>>({});
  const tabId = (id: AdminTabId) => `${baseId}-tab-${id}`;
  const panelId = `${baseId}-panel`;
  const activeLabel = ADMIN_TABS.find((t) => t.id === tab)?.label ?? '';
  const ActivePanel = ADMIN_PANELS[tab];

  const selectTab = (next: AdminTabId, focus: boolean) => {
    setTab(next);
    if (focus) tabRefs.current[next]?.focus();
  };

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    let nextIndex: number;
    switch (event.key) {
      case 'ArrowRight':
        nextIndex = (index + 1) % TAB_IDS.length;
        break;
      case 'ArrowLeft':
        nextIndex = (index - 1 + TAB_IDS.length) % TAB_IDS.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = TAB_IDS.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    selectTab(TAB_IDS[nextIndex], true);
  };

  return (
    <div className="admin98">
      <div className="admin98__heading">
        <h1 className="admin98__title">Admin dashboard</h1>
      </div>

      <div
        className="admin98__tabs"
        role="tablist"
        aria-label="Admin sections"
      >
        {ADMIN_TABS.map((t, index) => {
          const current = tab === t.id;
          return (
            <button
              key={t.id}
              ref={(node) => {
                tabRefs.current[t.id] = node;
              }}
              id={tabId(t.id)}
              type="button"
              role="tab"
              aria-selected={current}
              aria-controls={panelId}
              tabIndex={current ? 0 : -1}
              className="admin98__tab"
              onClick={() => selectTab(t.id, false)}
              onKeyDown={(event) => onTabKeyDown(event, index)}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="admin98__body">
        <div
          id={panelId}
          role="tabpanel"
          aria-labelledby={tabId(tab)}
          className="admin98__panel"
          tabIndex={0}
        >
          <AdminPanelViewport>
            <Suspense
              fallback={
                <p className="admin98__loading" aria-live="polite">
                  Loading…
                </p>
              }
            >
              <ActivePanel busy={busy} setBusy={setBusy} notify={setNotice} />
            </Suspense>
          </AdminPanelViewport>
        </div>
      </div>

      <div className="admin98__statusbar">
        <span className="admin98__status" role="status" aria-live="polite">
          {busy ? 'Working…' : notice}
        </span>
        <span className="admin98__status-meta" aria-hidden="true">
          {activeLabel}
        </span>
      </div>
    </div>
  );
}
