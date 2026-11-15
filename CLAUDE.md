# Serpent's Spine: Project Notes

An open-source browser game, built as a showcase: a first-person run along the spine of a stone serpent statue hanging in
the sky. The serpent never moves (owner's decision, 2026-11-15: it used to fly and swim; still stone makes obstacles
easy to place).
**The goal is to reach the serpent's head. There is no clock.** three.js + TypeScript + Vite, no UI framework.
Setup, scripts and the map of the code are in [README.md](README.md).

## Rules

### The project

- **This is a public repository.** Write code, comments and docs for a stranger reading them.
- **`specs/` is local only** and git-ignored (design mockups). Read it for design; never commit it or anything
  copied from it.
- **Pinned versions:** exact versions only (`.npmrc` has `save-exact` and `min-release-age`). Never install at
  `latest` without checking it has been out for a while.
- **Web only:** no Electron.
- **Before a commit:** `npm run check` and `npm run build` pass. Show the owner a short bullet list of what is in
  the commit first. No attribution lines in commit messages.

### What is on screen

- **three.js and nothing else: no React, no UI framework** (owner's decision; React was removed).
- **No title screen, no menus, no pause.** The page opens on the loading screen (plain HTML in `index.html`, driven
  by `src/boot.ts`) and goes straight into the run when the game is ready.
- **The HUD is drawn by three.js** (`src/hud/`). `art/` paints the artwork with the 2D canvas API into textures, in
  the pixels of the design's screen (1672 x 941, `constants/hud.ts`); `Hud.ts` shows them as quads in a second
  render pass and owns what changes (speed, distance, needle, lit key caps, the moving glints).
- **The HUD is a mask the player looks through** (owner's decisions):
  - Symmetrical: the right half mirrors the left, top and bottom.
  - Clean curves. The outline began from a mockup whose lines wobbled; that was an artefact, not the design.
  - Nothing between the brow (balance) and the two wings: fully see-through. The glass itself is slightly
    see-through.
  - Speed on the left, distance (to the head) on the right, balance in the middle. No time read-out.
  - The instruments are our own design, "an Iron Man visor in the game's Chinese dress": jade for what is well,
    pale gold lettering, cinnabar-red accents and danger, a key-fret border, chevron bars like scales, Chakra Petch
    type. The key hints are lettered along the left lip's curve. Keep new HUD pieces in this language.
  - No box-like marks that read as a missing icon (a red seal square was mistaken for one): draw a small icon that
    says what it is (a cloud scroll for speed, a serpent for distance).
  - Not brass, lacquer or heavy ornament (tried once, rejected).
  - Bent as if wrapped round the face, like a curved monitor (`hud/layout.ts`, strength `HUD_CURVE`, also a slider
    in the dev tools): the middle
    keeps the design's size and the sides grow. Every piece of the HUD is placed through the same bend.
    This bend is a stretch of a flat picture, not a real 3D mask, and it is hard to notice on a still screen.
  - Not built yet, on purpose: a pause button and dragon figures on the dial.

### How the code is organised

Follow the layout already there (it follows the owner's other games):

- **Tunable numbers live in `src/constants/`**, one file per topic, re-exported from `index.ts`. Import from
  `"../constants"`. Coordinates that only describe one drawing stay next to that drawing in `src/hud/art/`.
- **Each area keeps its types in its own `types.ts`** (`game/`, `hud/`, `i18n/`).
- **One class or one concern per file**, named for what it is (`Runner.ts`, `Needle.ts`). `Game.ts` only ties the
  parts together.
- **Player-visible text goes through `t()`** (`src/i18n/`), never as a literal. A translation can be much longer,
  so layouts must have room to grow. The loading screen shows only the game's name and one line.
- **Dev-only code sits behind `__DEBUG__`** (`src/debug/`), so production builds do not ship it.
- **Live-tunable numbers** are read from a part's `settings` object (keyed by constant name, defaults from
  `src/constants/`), so the dev tools can change them; add a new one there and in `debug/controls.ts`.

### Working on it

- **Performance:** before adding or changing a light, material, model, effect, per-frame code or the HUD, use the
  `keep-it-fast` skill (`.claude/skills/keep-it-fast/SKILL.md`).
- **Checking a visual change:** hold the run still with `?d=0.34&v=12&b=0.2` (time stops too, so two builds can be
  compared pixel for pixel). `?ref` shows the mockup from `specs/` behind the HUD. A 1672 x 941 window is one to one
  with the design. Say what was looked at and what was not; a type check is not a look.
- **Models and art: choose Blender or three.js first, and say which and why.** Blender (scripts in
  `tools/blender/`, exported to `public/models/`) for things that need real modelling and that the player looks at,
  such as the hands, the serpent, big props; three.js for effects, things that change shape, and simple repeated
  things. Check that Blender is installed before relying on it. Textures: CC0 or cleared for commercial use only.
- **The test room is gone:** the owner asked for the serpent's body early (2026-11-15), so pieces are now built and
  tried on the serpent's back (`World.ts`, `Serpent.ts`): HUD, first-person body, run, sprint, dive, hands.
