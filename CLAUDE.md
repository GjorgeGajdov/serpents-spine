# Serpent's Spine: Project Notes

An open-source browser game, built as a showcase: a first-person run along the spine of a stone serpent statue high above
the clouds. The serpent never moves (decided 2026-11-15: it used to fly and swim; still stone makes obstacles
easy to place).
**The goal is to reach the serpent's head. There is no clock.** three.js + TypeScript + Vite, no UI framework.
Setup, scripts and the map of the code are in [README.md](README.md). How each part works is in the code's comments and
`src/constants/`; this file keeps the rules and the decisions that the code cannot tell you.

## Rules

### The project

- **This is a public repository.** Write code, comments and docs for a stranger reading them.
- **`specs/` is local only** and git-ignored (design mockups, the plan, what is left). Read it for design; never commit it or
  anything copied from it. `specs/plan.md` has the list of what is left.
- **The Sonniss sounds never go in this repo** (`public/sfx/breath/`, `jump-effort/`, `slide/`, `wind/`, `wall-hit/`, git-ignored;
  decided 2026-12-03: their license forbids AI training, and GitHub's terms allow it on public repos). They live in the private
  `../private-assets/serpents-spine/`; `npm run assets` copies them in. A changed or new sound from the bundle goes there, not
  here. Never push the old history (`serpents-spine-early`, the backup bundles): it still has them.
- **Deploy with `npm run deploy` from the maintainer's machine** (`scripts/deploy.mjs`: private assets, build, wrangler). Not from
  GitHub: Cloudflare's Git build (Workers Builds) deployed every push to `main` until 2026-12-04, and it can't see the private
  sounds, so it published the game without them. Deploy only when the maintainer says so.
- **Pinned versions:** exact versions only (`.npmrc` has `save-exact` and `min-release-age`). Never install at
  `latest` without checking it has been out for a while.
- **Web only:** no Electron.
- **Before a commit:** `npm run check` and `npm run build` pass. Show the maintainer a short bullet list of what is in
  the commit first. No attribution lines in commit messages.

### What is on screen

- **three.js and nothing else: no React, no UI framework** (decided; React was removed).
- **No title screen, no menus.** The page opens on the loading screen (plain HTML in `index.html`, driven
  by `src/boot.ts`) and goes straight into the run when the game is ready.
- **The loading screen** is plain HTML (`index.html`, driven by `src/boot.ts`) in the HUD's look. Its bar is real progress
  (`bootStage`, weights in `constants/boot.ts`; load startup models with `game/loadModel.ts`). **Nothing is fetched or run while its
  opening emblem animation plays** (played on every visit, decided 2026-11-22: see `BOOT_START_MS`). **The serpent's head is not part of
  loading** (the biggest file): it is fetched once the run is `HEAD_FETCH_AT` of the way along, and the runner holds short of it if it
  is late (`HEAD_HOLD_BEFORE`); load any new big file that is only wanted late the same way. The emblem in `public/logo/` must stay in
  step with the loading screen's.
- **Two small cards, nothing more** (decided 2026-11-18): the pause (Esc; leaving the window also pauses) and, after a fall or
  crash, a black screen with a card that waits ("Try again"; the run never restarts by itself). After 3 falls in a visit
  (`CONTINUE_AFTER`, cleared by reaching the head) it offers "Continue from here" or "From the start" (decided 2026-11-21, for players
  who struggle). Both share a layout and an "Open source" link; the cursor is shown only on a card (`src/cursor.ts`).
- **Sunglasses** (G or the round button; on touch screens too): the right hand puts them on or off in any state except a crash, a
  card, the arrival at the head, or mid-animation. The shade is just the exposure (free on every device). They come off by themselves
  when the arrival begins. Dev: `?gp=`, `?gt=`, `?gw`.
- **The ending** (reworked 2026-11-22; numbers in `constants/ending.ts` and `run.ts`, the story in `specs/ending.md`): when the controls
  are taken (the arrival begins) the HUD's play pieces fade away (`Hud.setCinema`; the cards stay). The runner walks to a stop at the
  head (about 5 to 6 s: players did not wait for longer) and the music is cut so the roar breaks a silence. **The eyes' flare is a soft
  red halo sprite over each eye** (their own light is too small to be seen, and a brighter one washes out to white); it is compiled
  with the head and faded with the black screen through `Serpent.dim`, because exposure does not reach it. Then a quake (the roar
  through a limiter, jolts, an Android buzz) throws the runner over the edge **backward, looking up at the dragon**, to "Thanks for
  playing" and "Run again". The stone does not move. Tried and dropped: grit particles (white squares did not fit). Dev: "Simulate
  the end" and an "Ending" folder.
- **Touch screens are played sideways** (decided 2026-11-16): tilt balances, swipes jump and slide, a held finger in the middle runs
  faster, and faint columns say so for the first 5 s of play, once a visit (`hud/art/guide.ts`). The choice of how to balance starts
  the run by itself, once an iPhone has answered about its tilt (decided 2026-11-22). No pause gesture or button. Held upright, a
  picture asks to turn the phone (`src/rotate.ts`). **The phone's HUD is laid out for the balance** (decided 2026-11-22): the dial takes
  about half the width, speed and distance are small plain read-outs, the hints show gestures, and all four corners sit the same
  distance from the screen's edges (`TOUCH_CORNER_MARGIN_PX`, `hud/layout.ts`). Code: `src/game/Touch.ts`, `constants/touch.ts`.
- **The HUD is drawn by three.js** (`src/hud/`). `art/` paints the artwork with the 2D canvas API into textures, in
  the pixels of the design's screen (1672 x 941, `constants/hud.ts`); `Hud.ts` shows them as quads in a second
  render pass and owns what changes (speed, distance, needle, lit key caps).
- **The HUD is a simple, open-world HUD, no mask** (decided 2026-11-16: the helmet mask went with the move
  to an open-world feel):
  - No glass, frame or panels: the pieces float over the world. One soft shade darkens the whole top of the screen
    (not ovals behind the top's single pieces: those looked odd, 2026-11-16), so its read-outs read against
    a bright sky; a soft oval shade sits behind the key hints in the bottom-left corner (it works there).
  - Speed top left, distance (to the head) top right, balance in the middle at the top, key hints bottom left (one
    row a move, so longer translations just run on). No time read-out.
  - The instruments are our own design in the game's Chinese dress: jade for what is well, pale gold lettering,
    cinnabar-red accents and danger, a key-fret border, chevron bars like scales, Chakra Petch type. Keep new HUD
    pieces in this language.
  - No box-like marks that read as a missing icon (a red seal square was mistaken for one): draw a small icon that
    says what it is (a cloud scroll for speed, a serpent for distance).
  - Not brass, lacquer or heavy ornament (tried once, rejected).
  - Flat: no curve (a curved screen was tried and dropped, 2026-11-16).
  - Not built, on purpose: a pause button on the HUD (Esc is the pause).

### How the code is organised

Follow the layout already there (it follows the author's other games):

- **Tunable numbers live in `src/constants/`**, one file per topic, re-exported from `index.ts`. Import from
  `"../constants"`. Coordinates that only describe one drawing stay next to that drawing in `src/hud/art/`.
- **Each area keeps its types in its own `types.ts`** (`game/`, `hud/`, `i18n/`).
- **One class or one concern per file**, named for what it is (`Runner.ts`, `Needle.ts`). `Game.ts` only ties the
  parts together.
- **Player-visible text goes through `t()`** (`src/i18n/`), never as a literal. A translation can be much longer,
  so layouts must have room to grow. The loading screen shows only the game's name and one line (and the version, faint in the bottom-right corner).
- **Dev-only code sits behind `__DEBUG__`** (`src/debug/`), so production builds do not ship it.
- **Live-tunable numbers** are read from a part's `settings` object (keyed by constant name, defaults from
  `src/constants/`), so the dev tools can change them; add a new one there and in `debug/controls.ts`.

### Working on it

- **Performance:** before adding or changing a light, material, model, effect, per-frame code or the HUD, use the
  `keep-it-fast` skill (`.claude/skills/keep-it-fast/SKILL.md`).
- **The game scales to the device** (`src/quality/`, `constants/quality.ts`: a phone-to-desktop profile plus a level, measured behind
  the loading screen and stepped down, and back up, with the frame rate). Desktop is the game as designed. Anything new that costs
  per pixel, per vertex or in memory needs a level or profile that can turn it down; never change how the game plays to gain speed.
  After changing how the sky, the serpent or the quality code draws, compare the picture with the one before (the clouds once
  vanished with no error). Phones start at level 0 and climb to 1 at most (decided 2026-11-21: they care that it runs).
  **Phones and tablets load a lighter head and GPU-compressed (KTX2) `*-ktx.glb` copies of the models** (`compressedTextures`,
  `modelFor` in `game/loadModel.ts`), made from the JPEG ones by `node tools/ktx/convert.mjs`; desktops keep the JPEG ones.
  `Game`'s `ktx2` field must stay before `world` and `hands`: they start fetching models as they are built.
- **Constructor parameter properties** (`constructor(readonly x)`) must not be read in a field initializer of the same class:
  fields are defined first (`useDefineForClassFields`), so `x` is still undefined. Assign in the constructor body.
- **Headless browser runs** (software GL) use all of the maintainer's CPU: ask first, run one at a time at idle priority, and stop
  every process and server started when done.
- **Checking a visual change:** hold the run still with `?d=0.34&v=12&b=0.2` (time stops too, so two builds can be
  compared pixel for pixel). Add `&nohud` to hide the HUD for a clean picture of the world (a screenshot). For the README's looping
  picture, hold the run at `?d=0.12&v=13.5&b=0&nohud` and call `__loop(phase)` (0 to 1) from the console (`src/debug/loop.ts`).
  A 1672 x 941 window is one to one with the HUD's artwork. Say what was looked at and what was not; a type check is not a look.
- **Models and art: choose Blender or three.js first, and say which and why.** Blender (scripts in
  `tools/blender/`, exported to `public/models/`) for things that need real modelling and that the player looks at,
  such as the hands, the serpent, big props; three.js for effects, things that change shape, and simple repeated
  things. Check that Blender is installed before relying on it. Textures: CC0 or cleared for commercial use only.
  **After a model is exported to `public/models/`, make its phone copy too:** `node tools/ktx/convert.mjs <name>` (for the
  segment, obstacles, hands or lite head; the sunglasses have no pictures). A stale copy shows the old model on phones while
  desktop shows the new one.
- **The test room is gone:** the serpent's body was wanted early (2026-11-15), so pieces are now built and
  tried on the serpent's back (`World.ts`, `Serpent.ts`): HUD, first-person body, run, sprint, dive, hands.
