# NSDC Desktop — Interaction Roadmap

Status: proposed
Scope: the NSDC Windows 98 desktop (`site/src/desktop`)
Goal: make the desktop behave like a real windowed OS where that helps people find events, browse the archive, apply to the club, and administer content — without turning the site into a novelty.

This is deliberately a short list. A longer catalogue of ~100 possible interactions exists in the project conversation; anything not listed here is explicitly out of scope for now.

## Current state

Working today:

- Window drag, maximize, minimize, close, z-order focus (`WindowManager.jsx`, `Window.jsx`)
- Resize from one bottom-right grip only (`Window.jsx`)
- Maximize/restore with `prevRect`
- Taskbar buttons, Start menu, boot/logon/shutdown
- Route → window deep links (`RouteBridge.jsx`)
- Mobile compact mode: one full-screen window at a time (`WindowManager.jsx`)
- Reduced-motion handling in CSS
- A global command palette exists (`site/src/components/CommandPalette.tsx`, `site/src/lib/search.ts`) but is **not mounted in the desktop** — it belongs to the retired ink-on-paper shell (`App.tsx`).

Known constraints:

- One window per app: `openKeysRef` in `WindowManager.jsx` focuses an existing window instead of opening a second.
- Four-window cap with a "Not enough memory" dialog.
- `resizeWindow(id, width, height)` cannot move the origin, so edge resizing and snapping are impossible without the rect refactor below.
- `site/src/pages/*` and `App.tsx` are legacy entry points; `site/src/main.tsx` renders only `DesktopApp`. Do not add desktop features to `pages/*`.

## Guiding rules

1. Every interaction has a keyboard path. If it is mouse-only, it is not done.
2. Every new animation has a `prefers-reduced-motion` path.
3. No new dependency for window management, snapping, or search.
4. Reuse `site/src/lib/search.ts` rather than writing a second matcher.
5. New behaviour ships with unit tests where it is pure and Playwright coverage where it is visual.

---

## Phase 1 — The desktop feels real

### 1. Window rect refactor

Why: prerequisite for edge resizing, snapping, and remembered window geometry.

Change:

- `WindowManager.jsx`: replace `resizeWindow(id, width, height)` with `setWindowRect(id, { x, y, width, height })`; keep a single internal clamp helper.
- `Window.jsx`: compute the new rect from the pointer delta, the active edge/corner, and `app.minWidth` / `app.minHeight`.
- `WindowLayer.jsx`: pass the new handler through.
- `useWindowActions.js`: update the delegated action surface if it exposes resize.

Acceptance:

- Dragging the bottom-right grip still behaves exactly as before.
- `WindowManager.test.jsx` and `Window.test.jsx` pass with rect-shaped calls.
- No component still calls `resizeWindow(id, width, height)`.

Effort: M.

### 2. Eight-way resize

Change:

- `Window.jsx`: replace the single `.window__grip` with eight handles (N, S, E, W, NE, NW, SE, SW), each with `data-edge`.
- `os.css`: cursors `ns-resize`, `ew-resize`, `nwse-resize`, `nesw-resize`; handle thickness 4–6px; thicker on coarse pointers.
- Keep minimum size enforcement inside `Window.jsx`; never let a window's title bar leave the viewport.

Acceptance:

- Every edge and corner resizes in the expected direction.
- Minimum width/height per app is respected.
- Touch devices do not show resize handles.
- Playwright: resize from the left edge changes both `x` and `width`.

Effort: S after item 1.

### 3. Snap zones with preview and restore

Change:

- `WindowManager.jsx`: add `snapWindow(id, zone)` for `left`, `right`, `top` (maximize), `bottom`, `top-left`, `top-right`, `bottom-left`, `bottom-right`.
- `Window.jsx`: on drag, detect the pointer within 12px of a viewport edge; report the candidate zone upward; on drop, apply it.
- `WindowLayer.jsx` or `Desktop.jsx`: render a translucent preview rectangle for the candidate zone.
- Dragging a snapped or maximized window restores `prevRect` and continues the drag.
- `os.css`: preview styling, reduced-motion safe.

Acceptance:

- Drag to the left edge → half-screen; top → maximize; corners → quarters.
- Preview appears before release and disappears on cancel.
- Drag a snapped window away → previous size restored.
- Keyboard alternative: `Ctrl+Alt+←/→/↑`.

Effort: M.

### 4. Per-app window memory

Change:

- `WindowManager.jsx`: persist `{ appKey: { x, y, width, height } }` to `localStorage` under `nsdc.windowRects.v1`; load on `openApp`; save on drag/resize end (debounced).
- Never persist maximized state or dialogs; clamp restored rects to the current viewport.
- Private-mode storage failures fall back silently.

Acceptance:

- Resize and move Events, close it, reopen it → same rect.
- A rect saved on a wide screen is clamped on a narrow screen.
- Clearing site data resets to app defaults.

Effort: S.

### 5. Start menu search

Why: 15 programs and 31 routes; the current Start menu is a static list.

Change:

- `StartMenu.jsx`: add a search input at the top; filter `apps.jsx` entries by title, menu label, and keywords; keyboard: arrows, Enter, Esc; show "No programs match".
- Reuse the fuzzy matcher from `site/src/lib/search.ts` by extracting it, or add a small app-specific keyword map in `apps.jsx`. Do not duplicate the matcher.
- Persist nothing; the menu is ephemeral.

Acceptance:

- Type `ev` → Events is the first result; Enter opens it.
- Escape closes the menu; focus returns to Start.
- Screen readers announce the result count.

Effort: M.

---

## Phase 2 — The content is usable

### 6. Events search, filter, sort, calendar view

Files: `site/src/desktop/apps/EventsApp.tsx`, `site/src/lib/events.ts`, `site/src/desktop/styles/apps.css`.

Change:

- Add a text filter and an upcoming/past toggle; sort by date.
- Add a month calendar grid (pure date math, no library) with event dots; clicking a day filters the list.
- Empty states: "No events match" and "Nothing scheduled this month".
- Keep the selected event when switching between list and calendar.

Acceptance:

- Filtering to nonsense shows the empty state, not a blank pane.
- Calendar and list agree on the selected day.
- Keyboard: arrow between list items, Enter opens.

Effort: M.

### 7. Add to Calendar

Files: new `site/src/lib/ics.ts`, `site/src/desktop/apps/EventDetailApp.tsx`.

Change:

- Pure `buildIcs(event)` function: `BEGIN:VCALENDAR`, `VEVENT`, `DTSTART`/`DTEND` in UTC, `SUMMARY`, `LOCATION`, `DESCRIPTION`, `UID`, escaped text.
- Download via a Blob URL; also render a Google Calendar link.
- Unit tests for escaping, UTC conversion, and all-day events.

Acceptance:

- Downloading and importing the `.ics` creates the correct event time in IST.
- No server round trip.

Effort: S.

### 8. Archive lightbox

Files: `site/src/desktop/apps/ArchiveApp.tsx`, `site/src/desktop/apps/PhotoViewerApp.tsx`, `apps.css`.

Change:

- Arrow keys previous/next, Esc close, `+`/`-` zoom, `0` reset.
- Download link and caption.
- Preload the next image; keep the existing fallback for broken URLs.
- Return focus to the thumbnail that opened the viewer.

Acceptance:

- Keyboard-only browsing works.
- Zoom does not trap the pointer or overflow the window.
- Broken image still shows the branded placeholder.

Effort: S–M.

### 9. Recruit draft autosave and close guard

Files: `site/src/desktop/apps/RecruitApp.tsx`, `WindowManager.jsx` (close guard).

Change:

- Persist form values to `localStorage` under `nsdc.recruitDraft.v1` on change (debounced); restore on open with a "Continue your draft?" notice.
- Clear the draft after a successful submit.
- Add an optional `beforeClose` predicate per window; if it returns false, show a confirm dialog. Use it for Recruit and admin edit windows.

Acceptance:

- Reload mid-application → values restored.
- Successful submit clears the draft.
- Closing a dirty recruit form asks first.

Effort: S.

### 10. Admin upload feedback

Files: `site/src/components/admin/AdminMedia.tsx`, `AdminEmail.tsx`, `site/src/lib/media.ts`, `site/src/lib/image-variants.ts`.

Change:

- Use `XMLHttpRequest` for upload progress (fetch has no upload progress), or show an indeterminate state plus a spinner if the endpoint cannot report progress.
- Show per-file status: queued, uploading, processing variants, done, failed.
- Retry failed files; cancel in-flight uploads.
- Surface server error text instead of a generic failure.

Acceptance:

- A failed upload stays in the list with a Retry button.
- Progress reaches 100% before "done".
- Cancelling does not leave a stuck row.

Effort: M.

---

## Phase 3 — Trustworthy on phones and keyboards

### 11. Mobile gestures and safe areas

Files: `Window.jsx`, `Taskbar.jsx`, `os.css`, `apps.css`.

Change:

- Swipe down from the title bar closes the window on compact layouts (threshold ~80px), with an animated dismissal.
- `env(safe-area-inset-*)` padding on taskbar and window chrome.
- Window controls at least 44×44 CSS pixels on coarse pointers.
- Bottom inset so the taskbar does not sit under the home indicator.

Acceptance:

- 390px viewport: no horizontal overflow, controls are tappable, swipe closes.
- Landscape rotation keeps the active window usable.

Effort: M.

### 12. Keyboard and focus pass

Files: `Window.jsx`, `MessageBox.jsx`, `StartMenu.jsx`, `Desktop.jsx`, `useWindowActions.js`.

Change:

- Confirm every window action (move, resize, minimize, maximize, close, snap) has a keyboard path.
- `MessageBox` already traps Tab and handles Escape; restore focus to the opener when it closes and apply the same pattern to other dialogs.
- Announce window open/close/minimize via an `aria-live` region.
- Icon-only buttons keep explicit `aria-label`s.

Acceptance:

- Complete an event registration with the keyboard only.
- Axe reports no critical/serious findings on logon, About, Events, and Event detail.
- Tab never escapes a modal dialog.

Effort: M.

### 13. Reduced motion and contrast

Files: `os.css`, `apps.css`, `styles/*.css`.

Change:

- Wrap every new transition/animation in `@media (prefers-reduced-motion: no-preference)`.
- Verify focus rings and selection colours in forced-colors mode.
- Do not animate the snap preview or drag ghost under reduced motion.

Acceptance:

- `npx playwright test -c e2e/playwright.config.ts` (reducedMotion is already `reduce`) passes.
- Manual check in Windows High Contrast.

Effort: S.

### 14. URL and history sync

Files: `RouteBridge.jsx`, `useWindowActions.js`, `WindowManager.jsx`.

Change:

- Closing a routed window navigates to the next open window's route, falling back to `/` (`useWindowActions.js` already does this for close and minimize — keep it).
- Browser back/forward closes or reopens the matching window instead of leaving the desktop.
- Deep links to an event/project open the app and select the item.

Acceptance:

- Open `/registrations/<id>` directly → Event window with that event selected.
- Press Back → desktop, not a blank page.
- Forward → the same window reopens.

Effort: S–M.

### 15. Lazy apps and responsive images

Files: `apps.jsx`, `WindowLayer.jsx`, `Photo.tsx`, `lib/image-variants.ts`.

Change:

- Convert static app imports in `apps.jsx` to `React.lazy` with a small window-level Suspense fallback ("Starting …").
- Keep the initial desktop bundle free of admin and email chunks.
- Ensure archive images use `srcset`/`sizes` and lazy loading below the fold.

Acceptance:

- The desktop boot chunk does not include Admin* or Mail* code.
- Lighthouse performance on `/` does not regress.
- Archive images still render placeholders while loading.

Effort: S.

---

## Out of scope (deliberately)

Sounds, themes, wallpaper picker, custom cursors, screensaver, Easter eggs, Mission Control, Alt+Tab, linked snap resizing, taskbar thumbnails, session restore, Run dialog, window system menu, cascade/tile, PWA install, virtual desktops.

They add test surface without improving event discovery, archive browsing, recruitment, or admin work. Revisit only after Phases 1–3 ship.

## Verification per phase

- `npm run typecheck:site`
- `npm run lint`
- `npm test`
- `npm run build:all`
- `npx playwright test -c e2e/playwright.config.ts --project=chromium`
- Full three-browser run through the CI dispatch before deploying.

New Playwright coverage required:

- Phase 1: resize from an edge; snap left and restore; Start search launches an app; window memory across reload.
- Phase 2: event filter empty state; ICS download; archive keyboard navigation; recruit draft restore; failed upload retry.
- Phase 3: 390px swipe close; keyboard-only registration; back/forward window sync.

## Effort summary

| Phase | Items | Rough effort |
|---|---|---|
| 1 | Rect refactor, resize, snap, window memory, Start search | 3–4 days |
| 2 | Events calendar, ICS, lightbox, recruit draft, uploads | 3–4 days |
| 3 | Mobile, keyboard/focus, reduced motion, URL sync, lazy | 2–3 days |

Total: roughly 8–11 focused days, including tests.
