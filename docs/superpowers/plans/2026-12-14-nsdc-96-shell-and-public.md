# NSDC 96 Shell + Public Site Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put the NSDC 96 desktop over the real public site on `feat/nsdc-96`, with real content, events, projects, archive and accounts, then merge it into `main`.

**Architecture:** Keep the existing `site/src/lib` API clients and worker. Add a `site/src/desktop/` app built from the NSDC 96 shell; `site/src/main.tsx` mounts it under `BrowserRouter` + `AuthProvider`. Demo apps and `DemoStore` are not copied. Public apps read the real API; unwired apps stay out of the desktop until they work.

**Tech Stack:** Vite 8, React 19, React Router 7, plain CSS (NSDC 96), Vitest + Testing Library, existing TypeScript API clients.

**Spec:** `docs/superpowers/specs/2026-12-14-nsdc-96-real-site-design.md`

## Global Constraints

- Work only on `feat/nsdc-96` until the merge gate.
- No demo data, demo password, mock submissions, or fake socials.
- Keep real paths (`/registrations`, `/archive`, `/projects`, `/login`, `/register`).
- No Tailwind import in the desktop entry.
- Every enabled control does its action; disabled only when genuinely unavailable.
- 390–1440px, reduced motion, keyboard-first, focused window only.
- `npm run typecheck:site`, `npm test`, `npm run build:site` green at every task gate.

## Review Focus

1. Window title-bar presses on `_`, `□`, `×` must not be captured by drag; all three buttons work with a real mouse.
2. Empty/error API responses must show a 98 state, never a blank window.
3. Opening a window from a cold URL must focus it, and closing it must leave a valid route.
4. Auth state must survive window close/reopen and update Start/taskbar.
5. Mobile 390px must show one full-screen window with reachable taskbar.

---

### Task 1: Desktop entry and shell

**Files:**
- Create: `site/src/desktop/DesktopApp.tsx`, `site/src/desktop/data/club.ts`, `site/src/desktop/lib/useAsync.ts`
- Replace: `site/src/main.tsx`
- Modify: `site/index.html`, `site/tsconfig.json`, `vitest.config.ts`, `site/src/desktop/os/apps.jsx`, `site/src/desktop/os/StartMenu.jsx`, `site/src/desktop/os/WindowLayer.jsx`, `site/src/desktop/os/Window.jsx`, `site/src/desktop/os/Window.test.jsx`
- Copy: NSDC 96 `src/os`, `src/styles`, `src/assets/bliss.jpg` into `site/src/desktop/`

**Interfaces:**
- `DesktopApp(): JSX.Element` wraps `<AuthProvider><OS /></AuthProvider>`.
- `club.ts` exports `CLUB`, `SOCIALS`, `NAV`.
- `useAsync<T>(load: () => Promise<T>, deps)` returns `{ data, error, loading }`.

- [ ] Copy the shell, set `allowJs`, add the fixed `Window.jsx` and its regression test.
- [ ] Replace `main.tsx` with `BrowserRouter` + `DesktopApp` + the three theme stylesheets.
- [ ] Rewrite the app registry to real routes and only apps built in this plan.
- [ ] Replace `DemoStore` use in StartMenu with `useAuth`; real socials in the menu.
- [ ] Run `npm run build:site`, `npm run typecheck:site`, `npm test`; fix until green.
- [ ] Commit: `feat: mount NSDC 96 desktop shell`.

### Task 2: Real content windows

**Files:**
- Create: `site/src/desktop/apps/WelcomeApp.tsx`, `MailApp.tsx`, `MyComputerApp.tsx`, `AboutApp.tsx`, `TeamApp.tsx`, `AchievementsApp.tsx`
- Modify: `site/src/desktop/os/apps.jsx`

**Interfaces:**
- Uses `fetchContent()` / `FALLBACK_CONTENT` from `site/src/lib/content.ts`.
- Uses `loadSiteState()` from `site/src/lib/site.ts` and `listEvents()` for mail.

- [ ] Welcome: hero question, lede, motto, chapter, real socials.
- [ ] About: `about` + `origin` sections in Notepad, with paragraphs.
- [ ] Team: real bearers, role, cohort, links.
- [ ] Achievements: real achievements with dates.
- [ ] My Computer: chapter facts, live counts, signed-in user.
- [ ] Mail: announcement, next event, recruitment state (Apply only when open and recruit exists).
- [ ] Test each app with mocked lib calls; empty state must be honest.
- [ ] Commit: `feat: add real content windows`.

### Task 3: Events, projects, archive

**Files:**
- Create: `site/src/desktop/apps/EventsApp.tsx`, `ProjectsApp.tsx`, `ArchiveApp.tsx`, `PhotoViewerApp.tsx`, `Photo.tsx`
- Modify: `site/src/desktop/os/apps.jsx`

**Interfaces:**
- `listEvents()`, `formatEventDate`, `formatEventTimeRange`; `listProjects()`; `listMedia()`, `archiveSlides()`.
- Photo viewer takes `{ item }` params; archive opens it via `openApp('photoViewer', { params: { item } })`.

- [ ] Events table: real date/time/venue/status; selecting a row updates preview; no dead detail link yet.
- [ ] Projects tiles: real title/author/status/stack; filter by status only if it filters real data.
- [ ] Archive grid: album/item labels, images/videos, filter by album; photo viewer shows real image and next/prev.
- [ ] Loading/empty/error states in 98 status bars/message boxes.
- [ ] Tests for mapping and empty/error states.
- [ ] Commit: `feat: wire events projects and archive`.

### Task 4: Real accounts

**Files:**
- Create: `site/src/desktop/apps/LoginApp.tsx`, `SignupApp.tsx`
- Modify: `site/src/desktop/os/StartMenu.jsx`, `Taskbar.jsx`, `apps.jsx`

**Interfaces:**
- `useAuth()` → `{ user, loading, login, register, logout }`.
- Login fields: email, password, remember, optional admin code.
- Register fields: name, college email, mobile, password, optional admin code; success routes to `/verify-pending`.

- [ ] Login calls real `login`, maps API errors to the copy in `Login.tsx`.
- [ ] Signup calls real `register`, validates college email/password/mobile, routes to pending.
- [ ] Start shows signed-in name and Log off; tray reflects session; logout clears windows? (keep windows, update state).
- [ ] Tests with mocked `useAuth` for success and error.
- [ ] Commit: `feat: add real login and signup windows`.

### Task 5: Verification and merge gate

- [ ] `npm run typecheck:site`, `npm test`, `npm run build:site`, `npm run build`.
- [ ] Real browser check of every window and every enabled control at 390/768/1440.
- [ ] Cold deep links `/about`, `/team`, `/achievements`, `/registrations`, `/archive`, `/projects`, `/login`, `/register`.
- [ ] No `demo`, `DemoStore`, `mockSubmissions`, placeholder socials in `site/src/desktop`.
- [ ] Merge `feat/nsdc-96` into `main` only after the public site is green; admin/recruit continue after the first merge.
