# Plotter — design

Date: **2026-11-22**
Status: proposed revision. Supersedes the landing/dolly parts of
`2026-10-31-ink-on-paper-preview-design.md`.

## Intent

Give the NSDC site a fresh visual language — an instrument drawn by a plotter —
and remove the room dolly entirely. The landing's empty story stage becomes a
live data **Trace**; the rest of the site adopts the same grid, type scale and
panel language. In the same pass: visual polish, the known scroll/perf issues,
and a small set of trending components that survive the system's constraints.

## Goals

1. No dolly: no `RoomLayer`, no `RoomScene`/`RoomInstrument`/`room` chunks, no
   rAF corridor, no margin readout.
2. A Trace in the story stage centre, driven by data the landing already
   fetches.
3. A Plotter system across all public routes: dotted plot grid, larger display
   type, mono readouts, hairline panels, one signal accent.
4. Four additions: bento Now panel, odometer counters, a morphing recruitment
   pill, and one marquee band.
5. One passive scroll source for the story; reduced-motion and keyboard paths
   preserved; no new dependencies.

## Non-goals

- No WebGL or `three` in the site build.
- No dark theme, theme switch or route transitions.
- No new data layer, API calls or content model.
- No admin redesign; admin keeps its forms and tables, only inherits tokens.
- No invented numbers, reviews or claims.

## Anti-goals

Glassmorphism, neo-brutalism, claymorphism, Y2K, autoplay carousels,
scroll-jacking, fake data, shadows, and a fourth hue used decoratively.

## Constraints

- React 19 + Vite 8 + TypeScript strict + Tailwind 3 + GSAP 3.15.
- Existing fonts: Bespoke Serif (display), Switzer (body), Geist Mono (data).
- `prefers-reduced-motion` honoured everywhere; keyboard access everywhere.
- 1440, 1024, 820, 768 and 390 must all hold.
- Page backgrounds stay transparent; the scene owns the ground.
- Bundle must not grow: the dolly chunks are removed and the Trace is SVG/CSS.

## Approaches considered

| Approach | Verdict |
|---|---|
| Keep the dolly and sync its camera to the Trace | Rejected: keeps the rAF loop, the desktop-only split and two scroll models |
| **Remove the dolly; paper + Trace only** | **Chosen**: deletes the sync bug by construction; one scroll scene, one ground |
| Invert the whole site to a dark ground | Rejected: reworks every motif and the light-only contracts for a cosmetic gain |
| Draggable tile-field archive/projects | Rejected for now: large a11y and testing surface; the bento takes the useful part |

## The system

### Ground

Paper stays `#F2EEE3`. A dotted plot grid is drawn inside the existing
`PageScene` SVG frame — 24 × 24 user units, 0.6 radius dots at 18% of `faint`.
The grid appears on every non-admin route; `PageScene` is already hidden below
`md`, so phones keep plain paper. Landing now mounts `PageScene motif="room"`,
which renders the grid only (no motif drawing).

### Type

- `statement`: `clamp(3rem, 8.4vw, 8rem)`, line-height `0.95`, tracking `-0.035em`.
- `statement-sm`: `clamp(2rem, 3.8vw, 3.25rem)`, line-height `1.02`.
- Body stays `17px / 1.65`; labels stay `.mono`.
- One heading scale; no new faces.

### Colour

- `--color-seal` becomes the signal accent: **`#1F3FCB`** (cobalt). All existing
  `seal` utilities inherit it, so the change is two token lines, not a rename.
- `--color-alert`: **`#B33C1B`** (the old orange) reserved for errors only.
- Paper/ink/faint/quiet and the footer tones are unchanged.
- Contrast targets: seal on paper and paper on seal ≥ 4.5:1; alert on paper
  ≥ 4.5:1. Verify with a computed check, not by eye.

### Panels and controls

- `.panel`: 1px hairline border, 2px radius, transparent ground, 1.25rem padding.
- One primary button (ink fill, paper text) and one ghost button (hairline).
  Primary hover moves to seal; ghost hover deepens the border.
- No shadows, no gradients, no glass.

### Motion

- One easing: `--ease-ink` (`cubic-bezier(0.16, 1, 0.3, 1)`).
- Hover: card lift 2px, arrows shift 2px, buttons step and press.
- No scroll-reveal on cards, no parallax on text, no autoplay.
- Reduced motion: all motion rests, lines are complete, nothing is hidden.

## The Trace

An inline SVG in the centre of the pinned story stage.

- ViewBox `0 0 600 220`. Axis at `y = 150`, from `x = 40` to `x = 560`.
- Three markers at progress `0`, `1/3`, `2/3`; the line completes at `1`.
- Progress is written by `StoryStages` as `--trace-progress` on the stage
  element; the stroke uses `pathLength="1"`, `stroke-dasharray="1"` and
  `stroke-dashoffset: calc(1 - var(--trace-progress, 0))`. No React render per
  frame.
- Nodes: one per counted item, deterministic positions (`traceNodes`), capped
  at 6 per category, revealed by chapter. Links connect consecutive nodes.
- Readout: a real `<dl>` — `EVENTS`, `FRAMES`, `ACHIEVEMENTS`, `BEARERS` —
  padded to three digits. Unknown values are omitted, never zero-filled.
- Data source: `Landing.tsx` already holds `content`, `events` and `albums`;
  pass counts down. No new request.
- Empty state: if every count is unknown, the axis and markers still draw and
  the readout says `AWAITING LIVE DATA` in mono.
- Reduced motion: complete line, all nodes visible, no pulse.
- Below 768px: no SVG; a compact `01 / 02 / 03` strip and a two-column readout
  above the stacked chapters.

## Components

1. **Bento Now panel** — four hairline panels max: recruitment, next event,
   frames archived, events on record. Unknown panels are omitted. One panel
   spans wide on `sm+`; all stack at 390.
2. **Odometer** — padded digits rolling on a vertical strip, `aria-label` with
   the final value; instant under reduced motion.
3. **Recruitment pill** — `checking | open | closed`, `role="status"`, width and
   opacity transition only; no colour-only signal (label always present).
4. **Marquee band** — the existing `Marquee` inside one full-bleed ink band,
   factual phrases only (`NATIONAL STUDENT DATA CORPS`, `AMRITA BENGALURU`,
   `BUILD · LEARN · SHIP`, `EST. 2024`). Pauses on hover and on hidden tabs;
   static row under reduced motion.

**Deferred:** an archive film strip. `IndexStage` already owns that interaction;
revisit only after the core lands clean.

## Dolly removal

- `App.tsx`: the scene switch becomes `admin ? null : <PageScene motif={motif} />`
  for every route, including `/`.
- `SceneLayer.tsx`: keep `CursorLayer`; delete the room lazy imports and
  `RoomLayer`.
- Delete `design/room/RoomScene.tsx`, `RoomInstrument.tsx`, `room.ts`,
  `roomObjects.ts`.
- Correct `design/README.md`, `design/design.md`, `docs/baseline.md` and the
  earlier spec so they no longer describe a mounted dolly.

## Verification

- `npm run typecheck:site`, `npm test`, `npm run build:site`.
- No `RoomScene`/`RoomInstrument`/`room` chunk in `dist-site/assets`; no import
  of `design/room` anywhere in `site/`.
- Capture `/` at 1440, 820, 768 and 390; compare against the previous capture.
- Emulate reduced motion and confirm the complete line and static readout.
- Keyboard: Tab order through the story, Trace readout and Now panel links.
- Contrast: seal/paper, paper/seal, alert/paper, quiet/paper.
- `analyze_page_structure` on the preview URL (desktop and mobile) to compare
  band maps before and after.

## Left to the builder

- Exact grid opacity after seeing it on real hardware.
- Whether the recruitment pill lives in the Now panel or beside the "Join the
  corps" block.
- Whether the marquee sits between Projects and Events or before the footer.
- Deletion of the now-unused `design/room` folder (this spec says delete; the
  builder may keep it only if the kit is being published separately).
