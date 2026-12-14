# NSDC × Real Site — Design

**Date:** 2026-12-14
**Status:** Implemented — merged to `main`
**Branch:** `feat/nsdc-96`
**Worktree:** `C:\Amrita\nsdcaseb-96` (cut from `main` at `21b074a`; the uncommitted preview-refresh work in `C:\Amrita\nsdcaseb` is untouched)
**Visual reference:** `C:\Amrita\HAckathons\New folder\docs\superpowers\specs\2026-12-13-nsdc-96-design.md`

## Intent

The complete NSDC club site — real events, registrations, archive, projects,
recruitment, accounts and admin — presented as the NSDC Windows 95/98
desktop. The desktop is the interface, not a hero image. Every window is backed
by the existing Cloudflare Worker and D1 data; nothing is a demo.

This is a branch experiment: `main` keeps the ink-on-paper site exactly as it
is. If the branch wins, the same app can replace `site/` on `main` later.

## Goals

- Keep every public route and feature working against the real API.
- Keep the full admin console working, tab for tab.
- Keep the NSDC shell: boot, 98 logon, wallpaper, desktop icons, window
  manager, taskbar, Start menu, shutdown. The logon offers sign in, create
  account, password reset and continue as guest.
- Keep real URLs (`/registrations/:id`, `/projects/:id`, `/verify-email`, …),
  so existing links, QR codes and emailed tokens do not change.
- Keep the hidden `/admin` 404 door and server-side role checks.
- Work from 390px to 1440px, respect reduced motion, stay keyboard-usable.
- Build and deploy through the existing `build:site` → `dist-site` → worker
  path. No worker, D1, or schema changes.

## Non-goals

- New API endpoints, database tables, content types, or admin capabilities.
- A real operating system, filesystem, or persistent window layout. Windows
  reset on reload, as in the theme.
- Keeping any ink-on-paper page inside a 98 window.
- Offline/PWA support, sounds, or a second visual theme.
- Deploying the branch.

## Anti-goals

- A modern page wearing a 98 title bar.
- Demo passwords, demo submissions, placeholder forms, or dead buttons.
- Hiding a real feature because it is awkward in a window.
- A scaled-down desktop that is unusable on a phone.
- Changing the API to fit the shell.

## Constraints

- Vite + React 19 + strict TypeScript (theme `.jsx` is ported to `.tsx` as it is
  wired, so `npm run typecheck:site` stays green).
- Plain CSS with custom properties for the desktop app. No Tailwind inside it.
  The root teaser app is untouched. Worker changes are limited to the static
  route/sitemap metadata in `worker/meta.ts` for the new public windows
  (`/about`, `/team`, `/achievements`); no API, D1 or schema changes.
- Existing `site/src/lib/*` clients stay the source of truth; no duplicate fetch
  logic. API contracts do not change. Integration touch-points inside `lib`
  (search result href mapping, active-window metadata) may be adapted with
  their tests, not duplicated in the UI.
- No new runtime dependency. `@tiptap/*`, `xss`, `gsap`, `three` remain where
  already used by the worker-adjacent libs; GSAP/Three are not used by the
  desktop UI.
- Tahoma / MS Sans Serif system stack; hand-drawn pixel SVG icons; no Microsoft
  fonts, logos or sounds. Bliss wallpaper is supplied by the owner.
- Boot screen once per tab session, skippable by click or key, instant under
  reduced motion. Banner/token routes may skip it.
- One window at a time on phones; four-window cap on desktop stays.
- Admin tables and long forms must fit or scroll inside a window, never the page.

## Approaches considered

1. **Theme-first: keep NSDC, connect the real site behind it (chosen).**
   Copy the finished shell into `site/`, then replace its demo store and content
   module with the real API clients and rebuild the missing screens with the
   theme's primitives. Visual fidelity is fixed by construction; work goes into
   data, forms and new windows.
2. **Site-first: keep the real app, wrap it in the shell.**
   Import the window manager into the existing pages. Least logic rewritten,
   but every page still needs a 98 reskin, and the "modern page in a window"
   risk is high. Rejected as the slower path to a coherent desktop.
3. **Parallel `/96` app sharing `site/src/lib`.**
   Safest for the live site, but duplicates routing and UI, and does not make
   the branch *this site* in the theme. Rejected.

## Architecture

The branch keeps the repo structure but replaces the `site/` front end.

```text
site/
  index.html                 real metadata + static 98 fallback
  src/
    main.tsx                 BrowserRouter + root imports
    App.tsx                  AuthProvider + OS
    os/                      ported NSDC shell (boot, desktop, windows,
                             taskbar, start menu, explorer, notepad, dialogs)
    apps/                    route apps, backed by real data
    components/              shared 98 widgets (tables, fields, tabs, status
                             bars, image pickers, rich-text field)
    lib/                     existing API clients, auth, image variants, search,
                             focus trap, metadata (contracts unchanged)
    styles/                  win96.css, os.css, apps.css
    test/                    theme tests ported alongside their files
worker/                      unchanged except meta.ts static route lists
```

The root `src/` teaser, `design/`, `public/`, `docs/` and Wrangler configs stay
in place. `site/vite.config.ts` keeps the `/api` proxy and `../dist-site`
output. The desktop app does not import `design/`.

### Routing

- `BrowserRouter` with the real path scheme. The theme's exact-match registry
  becomes a registry with exact and pattern routes (`/registrations/:id`,
  `/projects/:id`).
- URL ↔ window sync stays: opening an app that is not already open pushes its
  route; focusing an already-open window replaces the current entry; closing or
  minimizing the active window replaces it with the next open route or `/`; a
  cold URL boots the right window over the desktop.
- Browser back/forward moves between distinct routes the user opened, not
  between focus changes. That keeps history useful without duplicate entries.
- The worker's SPA asset handling already serves unknown paths; only
  `worker/meta.ts` route/sitemap metadata is updated so `/about`, `/team` and
  `/achievements` answer 200 and appear in route copy. No Wrangler route
  changes.
- `/#/...` theme links are not kept; no redirect needed on a never-deployed
  branch.

### Route and app map

| Path | Window / app | Real source |
|---|---|---|
| `/` | Desktop + Welcome.txt + "You got mail" | content, site state, next event |
| `/about` | About.txt (Notepad) | `content.fetchContent()` sections + fallback |
| `/team` | Team (Contacts) | `content.bearers` with links/photos |
| `/achievements` | Achievements (Explorer) | `content.achievements` |
| `/registrations` | Events (Explorer) | `listEvents()` |
| `/registrations/:id` | Event Detail window | `getEvent`, `myRegistration`, `registerForEvent`, `cancelRegistration`, ICS, share |
| `/archive` | Archive (thumbnails) | `listMedia()`, albums/items, video embeds |
| `/projects` | Projects (large icons/list) | `listProjects()` |
| `/projects/:id` | Project Detail window | project, stack, links, testimonial, related event |
| `/recruit` | Join NSDC wizard + status lookup | recruitment lib, `site.recruitment_open` |
| `/login` | Enter Network Password | `auth.login` |
| `/register` | Add User | `auth.register`, college-email rules |
| `/verify-pending` | Mailbox dialog | resend verification |
| `/verify-email?token=` | Verification dialog | `verifyEmail` |
| `/reset-password?token=` | Reset dialog | `resetPassword`, `forgotPassword` |
| `/admin` | Control Panel behind 404 door | `admin` lib, 9 tabs |
| `*` | Cannot find file dialog | 98 error box |

`/media` keeps redirecting to `/archive`. `/forms` and any other demo-only app
are removed. My Computer stays as an informational window (chapter, status,
signed-in user, build), not a fake filesystem. The theme's command palette is
replaced by a **Start > Find** window using the existing `search.ts` over
events, projects and content; `Ctrl+K` opens it.

### Content placement

The current landing page's editorial content is distributed, not dropped:
Welcome.txt carries the hero question, tagline, lede and motto; About.txt carries
the about/origin sections and closing copy; My Computer carries chapter facts
(founded, location, mentor, live counts); Events, Projects, Archive and Team own
their sections; the announcement and recruitment state live in "You got mail"
and the taskbar tray. No second marketing page is built.

### Data and state

- `AuthProvider` wraps the OS. Boot does not wait for the session.
- Remove `DemoStore`, `src/data/content.js`, mock submissions, demo password and
  placeholder photos entirely.
- Public reads keep their existing resilience: `fetchContent()` falls back to
  `FALLBACK_CONTENT`; other endpoints show a 98 error dialog with a retry, never
  a blank window.
- Site state (`/api/site`) drives the "You got mail" window, the taskbar tray
  notice, and whether Join NSDC is open.
- Mutations are the real ones: event registration/waitlist/cancel, recruitment
  submit, login/register/logout, admin CRUD, uploads, CSV exports, broadcasts.
- Guests must answer the same required event questions as members (the worker
  validates them); the wizard asks them. Guest cancellation is not offered
  because the API only cancels a signed-in user's own registration — the guest
  receipt shows the organizer contact instead. Members keep cancel.
- Open windows refetch on focus after a mutation and when their data version
  changes. A small invalidation signal clears the site-state and Find caches so
  an admin edit is visible in an already-open public window, not just after a
  reload.
- HTML from D1 (event/project descriptions) stays sanitized through the same
  `xss` path before rendering.
- Deferred data loads show a 98 status-bar "Loading…" rather than a spinner.
- Errors use the 98 message box, with the human copy already written in the
  current pages.

### Admin

- `/admin` still looks like the normal "Cannot find file" dialog; clicking the
  middle `0` reveals Control Panel in place. Server-side auth/role checks remain
  the only real gate.
- Start > Settings > Control Panel also appears when the signed-in user's role
  is `ob`.
- Control Panel is one window with a 98 tab strip: Overview, Events,
  Registrations, Recruitment, Email, Projects, Gallery, Content, Accounts.
- Each tab ports the logic and validation of its current component, with 98
  tables, fields, toolbars and dialogs. The TipTap rich-text editor stays (wearing
  98 chrome) so formatting is not lost; poster/gallery uploads keep the existing
  compression and variant code.
- **Branch bridge:** the first merged branch mounts the complete existing admin
  console as a same-origin document (`admin-console.html`) inside the Control
  Panel window. The 98 gate, 404 door, title bar and session stay; the console
  body is the existing functional app with a 98-tinted stylesheet. Porting each
  tab to native 98 primitives remains a follow-up so no admin action is lost in
  the merge.
- Admin is the largest port; it lands last, tab by tab, and is not considered
  done until every action in the current console has a working equivalent.

### Visual system

- Adopt the theme's `win96.css`, `os.css`, `apps.css`, pixel icons, bevels,
  title bars, menu bars, status bars and window animations as-is.
- New screens reuse the theme's `Explorer`, `Notepad`, `Contacts`, `Tabs`,
  `Button`, `Field`, `Select`, `Checkbox`, `MessageBox` primitives plus a small
  98 table/form kit. No new visual language.
- Bliss wallpaper and theme favicon move into `public/`; the real brand logo,
  fonts and OG assets stay available to metadata.
- The desktop app loads no Tailwind, no Bespoke/Switzer fonts, no custom cursor.
- Window sizes get min/max rules per app; on phones every non-dialog app is
  full-screen above the taskbar.

### Accessibility

- Only the focused window is interactive; background windows are `inert` (theme
  behaviour). Taskbar can refocus.
- Focus moves into a window on open, returns to the taskbar/desktop on close,
  and moves to the first invalid field on failed form submit.
- Real `h1`/labels/errors remain in each app; the existing `focus-trap` and
  `useDocumentMeta` hooks are reused.
- All animations have instant reduced-motion fallbacks.
- Colour is never the only status cue; registration states get text + icon.

### Interaction contract — no dead controls

Every enabled control must do what it says, against the real system. This is a
release gate, not a polish item.

- **Enabled = works.** Desktop icons, Start menu entries, taskbar buttons,
  window controls, menu commands, toolbar buttons, tabs, table rows, filter
  selects, links, form submits, back/cancel/close, uploads, exports, retries and
  destructive actions all perform their action and show the result.
- **Disabled = genuinely unavailable.** A control may only be disabled when the
  action is impossible in the current state (for example Paste with an empty
  clipboard, or Cancel with no registration). Disabled items are visibly
  disabled and never the home of a feature.
- **No demo handlers.** Delete the theme's "This option is not available in the
  demo", "sent (demo)", placeholder-socials and demo-password paths. Replace
  each with the real action or remove the control.
- **Menus shrink to what works.** Each app's menu bar keeps File > Close,
  Help > About and the commands that genuinely exist (Find, navigation, view
  switching, refresh). Decorative commands with no honest action are removed
  rather than left as enabled no-ops.
- **Selection does something.** Clicking a row, icon, photo or project opens its
  detail/viewer; filters and tabs change the list; Back returns to the previous
  view; every open window can be reached again from its desktop icon or Start
  entry.
- **Stateful controls are honest.** Loading, empty, error, signed-out, closed
  registration, closed recruitment, full capacity and waitlist states each show
  the correct controls for that state; no control pretends an unavailable
  action is possible.
- **Socials, mail and downloads are real.** Instagram, LinkedIn and Discord open
  the real club URLs; email opens a mail client; ICS downloads a real file;
  share uses the real share path.
- **Destructive actions confirm.** Cancel registration, delete, lock, close
  registration and similar actions show a 98 confirm dialog and report the
  outcome.

Verification for this contract:

- A per-app control matrix is written before the app is built (control, action,
  expected result) and checked off in the phase gate.
- A Playwright control sweep opens every app window and exercises every enabled
  control against seeded local data, including one happy path and one failure
  path per form.
- A grep gate rejects `demo`, `not available`, `placeholder`, `TODO` and
  `onClick={() => {}}` in `site/src`, except the historical README notes.
- Manual keyboard pass: every control reachable by Tab, every dialog closable
  with Escape, every action result announced or focused.

## Feature parity checklist

Public: landing content, next event, people, achievements, event list/detail,
member and guest registration, waitlist, cancellation, event questions, ICS
download, share, archive albums/photos/videos/lightbox, project list/detail/
stack/links/testimonial/related event, recruitment open/closed, application and
status lookup, announcement, login/register/verify/reset, 404/admin door.

Admin: stats; event create/edit/close/archive/poster; roster + cancel; waitlist;
recruitment decisions/open toggle/CSV; outbox/retry/broadcast/test email; project
CRUD; album/item CRUD and photo upload/delete; bearers/achievements CRUD and
portrait upload; account search/role/verified/delete/verification email/CSV.

Ops: per-window document title/description/robots, canonical/sitemap/robots
untouched (worker), no-JS fallback rewritten as a 98 readme, same-origin
cookies, no new tracking.

## Phases

Each phase ends with a green `npm run typecheck:site`, `npm test`,
`npm run build:site`, a manual check of the windows it touched, and a completed
control matrix for every app added in that phase. A phase with an enabled
control that does nothing is not done.

1. **Foundation** — port the shell to `site/` as TypeScript, wire BrowserRouter,
   assets and styles; empty real-data apps; remove DemoStore/content.js and the
   old page/component files as their replacements land; keep theme tests; build
   green.
2. **Read surfaces** — desktop/welcome/mail/site state, About, Team,
   Achievements, Events list, Archive grid + viewer, Projects list, My Computer,
   Find. All real data, loading/empty/error states.
3. **Detail and transactions** — event detail, three-step registration (member
   and guest), questions, waitlist, cancel, ICS, share; project detail; archive
   filters/lightbox/video; related projects.
4. **Recruitment and accounts** — Join wizard with real validation and status
   lookup; login/register; verify pending/email/reset; session in tray; logout;
   signed-in-only admin shortcut.
5. **Admin** — 404 door, gate, then all nine tabs with every current action.
6. **Polish and proof** — mobile 390/768/1440 pass, keyboard/reduced-motion pass,
   a desktop Playwright suite covering deep links, registration, admin door and
   recruit plus the control sweep; replace the old modern-DOM specs on this
   branch (they stay on `main`); remove dead theme code; update README with
   branch instructions and screenshots.

## Verification

- `npm run typecheck:site` (strict TS, theme ported).
- `npm test` (ported theme tests + existing lib/worker tests).
- `npm run build:site` and `npm run build` (teaser unaffected).
- Full-stack local run per README: wrangler on `:8787`, site on `:5174`.
- Playwright desktop suite: cold deep links, open/focus/close/minimize/maximize
  windows, register for a seeded event (member and guest), admin door + one read
  action per tab, recruit submit against the local D1, plus the per-app control
  sweep. Chromium is the gate; Firefox and WebKit run the same suite when green.
  The old modern-DOM specs are replaced on this branch, not silently deleted —
  `main` keeps them.
- Manual: 390px, 768px, 1440px; keyboard-only; reduced motion; signed-out,
  member and ob sessions.
- Control gate: every enabled control listed in the app matrices has a proven
  result; every disabled control is disabled for a state reason, not a missing
  feature.
- Grep gate: no `datacorps`, no `DemoStore`, no `mockSubmissions`, no
  "not available in the demo", no "sent (demo)", no placeholder socials, no
  placeholder photo paths, no theme `content.js` imports.

## Risks and mitigations

- **Admin console size (~150 KB of current UI).** Port logic first, markup
  second, one tab per task; land Overview → Events → Registrations → Recruitment
  → Email → Projects → Gallery → Content → Accounts.
- **Dynamic routes in a fixed app registry.** Extend the registry once with
  pattern matching and keep the rest of the manager untouched.
- **TypeScript port churn.** Convert shell files in the same task that first
  edits them; leaf tests follow their component.
- **Mobile admin tables.** Use stacked rows inside the window and horizontal
  scroll only inside the panel, never the page.
- **Tailwind/98 CSS bleed.** Separate entry and styles; the root app keeps its
  own CSS. Verify no `@tailwind` import in the desktop entry.
- **Window control clicks swallowed by title-bar drag.** The reference theme
  captures the pointer on any title-bar press, including presses on
  minimize/maximize/close, so the real click retargets to the title bar and the
  buttons never fire. The fix is to skip drag capture when the press starts in
  `.window__buttons`, plus a regression test (verified in the reference theme
  before the port). Keep both when the shell is copied.
- **Boot friction on emailed links.** Skip boot for `verify-email` and
  `reset-password` routes; boot once per tab elsewhere.
- **SEO continuity.** `worker/meta.ts` gains the three new static routes in its
  known-route, sitemap and route-copy lists; robots disallows `/admin` and
  `/admin-console.html`. The admin document is a known asset but not a sitemap
  entry. Keep the static fallback. The desktop look does not remove real
  headings.
- **Admin frame CSP.** Ordinary pages keep `frame-ancestors 'none'` and retain
  the YouTube frame source for archive embeds. Only `/admin-console.html` gets
  `frame-ancestors 'self'` (and no frame source), plus `X-Robots-Tag: noindex`.
  Any other origin is still refused.
- **Stale open windows.** Refetch on focus and on a shared data-version bump
  after mutations; clear the cached site state and Find index.

## Decisions made here (owner can override)

- The branch replaces the modern front end entirely; no "classic site" link.
- Real path URLs are kept; the theme's hash URLs are dropped.
- The 404 admin door stays; Control Panel also appears in Start for `ob` users.
- Theme apps that map to real content (About, Team, Achievements, My Computer)
  stay; demo-only Forms and fake filesystem views go.
- The theme shell is ported to TypeScript rather than left as `.jsx`.
- Boot runs once per tab session, and not on token-bearing routes.
- After boot, `/` shows the 98 logon when no session exists. It offers sign in,
  create account, password reset and continue as guest, and remembers the choice
  for the tab. Deep links, auth routes and a live session go straight to the
  desktop.
- `worker/meta.ts` gains only the static route/sitemap entries for `/about`,
  `/team` and `/achievements`; no API or schema changes.
- Guests answer required event questions; guest cancellation is hidden because
  the API only supports a signed-in user cancelling their own registration.
- Opening a window pushes history; focusing an open one replaces; closing or
  minimizing the active one replaces with the next route.
- `search.ts` result hrefs and active-window metadata are adapted inside `lib`
  with tests; their API contracts stay unchanged.
- Landing editorial copy is distributed across Welcome, About and My Computer
  rather than rebuilt as a separate home page.
- The old modern-DOM Playwright specs are replaced on this branch and remain on
  `main`.
- The admin console is bridged through `admin-console.html` in a same-origin
  frame for this merge; a native 98 port of its tabs follows without removing
  the bridge until parity is proven.

## What is left to the builder

- Exact 98 layout for each new screen, within the theme's primitives.
- Window default/min/max sizes per app.
- Which window opens focused when several deep links exist at once.
- 98 copy for empty/error states, consistent with the existing human copy.
- Test file placement and fixture shape, following the theme's current tests.
