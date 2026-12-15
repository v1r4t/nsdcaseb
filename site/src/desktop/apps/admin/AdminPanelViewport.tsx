import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ADMIN_SHADOW_CSS } from './shadowStyles';

/**
 * Hosts the ink-on-paper admin panels in an open shadow root so their Tailwind
 * and design-system CSS cannot leak into the 98 desktop. React 19 attaches
 * portal event listeners to the portal container itself, inside the shadow
 * tree, so panel interactions keep working. When attachShadow is unavailable
 * (older test environments), fall back to rendering into the host directly.
 */
export default function AdminPanelViewport({ children }: { children: ReactNode }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [target, setTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let shadow: ShadowRoot | null = host.shadowRoot;
    if (!shadow && typeof host.attachShadow === 'function') {
      try {
        shadow = host.attachShadow({ mode: 'open' });
      } catch {
        shadow = null;
      }
    }

    if (shadow) {
      let container = shadow.querySelector<HTMLElement>('.admin-console-root');
      if (!container) {
        if (
          ADMIN_SHADOW_CSS &&
          !shadow.querySelector('style[data-admin-console-styles]')
        ) {
          const style = document.createElement('style');
          style.setAttribute('data-admin-console-styles', '');
          style.textContent = ADMIN_SHADOW_CSS;
          shadow.appendChild(style);
        }
        container = document.createElement('div');
        container.className = 'admin-console-root';
        shadow.appendChild(container);
      }
      setTarget(container);
      return;
    }

    let container = host.querySelector<HTMLElement>('.admin-console-root');
    if (!container) {
      container = document.createElement('div');
      container.className = 'admin-console-root';
      host.appendChild(container);
    }
    setTarget(container);
  }, []);

  return (
    <div
      ref={hostRef}
      className="admin98__viewport"
      data-testid="admin-console-host"
    >
      {target ? createPortal(children, target) : null}
    </div>
  );
}
