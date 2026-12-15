import indexCss from '../../../index.css?inline';
import bridgeCss from '../../../admin-bridge.css?inline';

/**
 * `index.css` and `admin-bridge.css` are written for a document: their `:root`
 * tokens, `html`/`body` base rules and `body ...` bridge overrides do not match
 * inside a shadow tree. These scoped rules restore the same look inside the
 * shadow wrapper, and are appended after the compiled admin CSS.
 */
const SHADOW_BASE_CSS = `
.admin-console-root {
  --color-paper: #f2eee3;
  --color-ink: #111110;
  --color-faint: #67635a;
  --color-seal: #b33c1b;
  --color-quiet: #5f5b53;
  --color-footer-muted: #98968f;
  --color-footer-accent: #dd7048;
  --font-display: "Bespoke Serif", "Iowan Old Style", Georgia, serif;
  --font-serif: "Bespoke Serif", "Iowan Old Style", Georgia, serif;
  --font-sans: "Switzer", "Switzer Fallback", system-ui, -apple-system, "Segoe UI", Arial, sans-serif;
  --font-mono: "Geist Mono", ui-monospace, SFMono-Regular, monospace;
  --ease-ink: cubic-bezier(0.16, 1, 0.3, 1);
  --hairline: color-mix(in srgb, var(--color-faint) 35%, transparent);
  --gutter: 1.5rem;
  min-height: 100%;
  margin: 0;
  background: #c0c0c0;
  color: #000000;
  font-family: Tahoma, "MS Sans Serif", "Segoe UI", sans-serif;
  font-size: 17px;
  line-height: 1.6;
  -webkit-font-smoothing: antialiased;
}

@media (min-width: 768px) {
  .admin-console-root {
    --gutter: 2.5rem;
  }
}

.admin-console-root .wrap {
  max-width: none;
  padding: 12px;
}

.admin-console-root .font-display,
.admin-console-root .statement,
.admin-console-root .statement-sm {
  font-family: Tahoma, "MS Sans Serif", "Segoe UI", sans-serif !important;
  letter-spacing: 0 !important;
}

.admin-console-root .btn-primary,
.admin-console-root .btn-ghost {
  border: 1px solid #808080;
  background: #c0c0c0;
  color: #000000;
  padding: 4px 10px;
  font-family: Tahoma, "MS Sans Serif", "Segoe UI", sans-serif;
  font-size: 12px;
}

.admin-console-root input,
.admin-console-root select,
.admin-console-root textarea {
  background: #ffffff;
  border: 1px solid #808080;
  color: #000000;
  font-family: Tahoma, "MS Sans Serif", "Segoe UI", sans-serif;
}

.admin98__loading {
  margin: 0;
  padding: 14px;
  color: #404040;
  font-family: Tahoma, "MS Sans Serif", "Segoe UI", sans-serif;
  font-size: 12px;
}
`;

function asCss(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export const ADMIN_SHADOW_CSS = [
  asCss(indexCss),
  asCss(bridgeCss),
  SHADOW_BASE_CSS,
].filter(Boolean).join('\n');
