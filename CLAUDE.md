# Serpent's Spine: Project Notes

An open-source browser game, built as a showcase: a first-person run along the spine of a stone serpent statue high above
the clouds. The serpent never moves (decided 2026-11-15: it used to fly and swim; still stone makes obstacles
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
- **Before a commit:** `npm run check` and `npm run build` pass. Show the maintainer a short bullet list of what is in
  the commit first. No attribution lines in commit messages.

### What is on screen

- **three.js and nothing else: no React, no UI framework** (decided; React was removed).
- **No title screen, no menus.** The page opens on the loading screen (plain HTML in `index.html`, driven
  by `src/boot.ts`) and goes straight into the run when the game is ready.
- **The loading screen** (plain HTML in `index.html`) uses the HUD's look: a row of upright chevron cells like its bars, lit one
  by one in place. Only a transform or an opacity changes, no blur, and it shows the game's name and one line. It opens with a
  short animation of the emblem (ring, dotted ring, serpent's wave, cinnabar head, then the name), played on every visit (decided
  2026-11-22: not only the first), and **nothing is fetched or run while it plays**: `index.html`'s own script loads the game's
  code and asks for the startup models only after `BOOT_START_MS`, so it cannot stutter. The bar then fills at a paced rate
  (`BOOT_CELL_MS`), never ahead of the real progress. The logo files are in `public/logo/` (not loaded by the game; the emblem
  there is drawn from the loading screen's own, keep them in step). The bar is real
  progress: report a step with `bootStage` (weights in `constants/boot.ts`), and load a startup model with `game/loadModel.ts`. A download that fails is tried again (`src/net.ts`, `LOAD_TRIES`); if a needed model still cannot arrive, a card says so and offers to reload (`src/failed.ts`).
  The serpent's head is deliberately not part of it (it is the biggest file): it is fetched once the run is a tenth of the way along (`HEAD_FETCH_AT`, a place not a timer, so a jump ahead fetches it at once)
  (`SerpentHead.begin()`), and the runner holds short of it on a slow connection (`HEAD_HOLD_BEFORE`). Load any new big file that
  is only wanted late the same way, not at startup.
- **Two small cards, nothing more** (decided 2026-11-18, replacing a bare pause): Esc pauses (so does leaving the
  window), Esc or Enter carries on, and the world freezes and dims under the card. After a fall or a crash the screen
  goes black and a card waits for the player ("Try again": Enter or Space, or a tap; the run does not restart by
  itself). After 5 falls or crashes in a visit (`CONTINUE_AFTER`, cleared by reaching the head) the card offers a second
  choice, decided 2026-11-21 for players who struggle: two buttons replace the one move, on every device: "Continue from here" (Enter, Space, or the button) runs
  on from a run-up before where the run ended, never in a gap (`Runner.countFall`); "From the start" (R, or its button)
  goes back to the tail. A tap beside the buttons does nothing. It is offered on every fall after the fifth. Both cards have the same layout and an "Open source" link (`REPO_URL`, `constants/pause.ts`). The cursor
  is hidden while playing and shown only on a card, as the game's own pointer with a hover state (`src/cursor.ts`).
- **Sunglasses (built 2026-11-18, on touch screens too):** **G**, or the round gold-ringed button above the sound button (a tap on touch, where there is no key), puts them on
  or takes them off with the **right hand** (`game/Glasses.ts` is the state, `Hands.ts` draws the arm along a path of keys in
  `constants/glasses.ts`, model from `tools/blender/glasses.py`). The right arm does it in any
  state (a jump, a slide, a fall: the path is blended over the pose), but not in a crash, on a card, once the arrival at the head
  begins, or during the animation. The shade is just the exposure, a plain dim (free, every
  device), following the animation (`Glasses.tintAt`): it comes in and goes out under the dark blink as the glasses cross the eyes,
  so nothing fades on its own afterwards. **They come off by themselves when the arrival begins** (as the ending's music starts); the player's choice is kept
  and applies to the next run. The sounds are made in the browser (`Sound.tick`, `Sound.swish`). Dev: `?gp=0.5` or `?gt=0.5`
  holds the put-on or take-off at that point, `?gw` has them on.
- **The ending (built 2026-11-19):** the runner reaches the head and stands. After about 1 s the head's eyes flare for about
  0.35 s (igniting the instant the roar starts, turning a pure, piercing red and staying red, with a slow pulse; kept low, because a bright glow washes out to white) while the view slowly pushes in, and the moment the glow peaks a quake starts (about 4 s): a roar (a deep, guttural dragon roar with a deeper one under it, both generated with Stable Audio 3), a boom and a rumble made
  in the browser, beats that come quicker, the music fading out, the mouse look switched off, the view and head thrown left and
  right, the arms flinging about, the needle swinging wildly (the balance is driven by hand, irregular and then leaning to one
  side), the runner walking backward (about 8 m, faster and faster) and staggering out across the back, quickening toward the edge. Once they are near the edge, the shaking throws them
  over it: they fall **backward with the speed they had, looking up at the dragon** (the drop is slow until they are out past the flank, so the view does not sink into the body), and the screen goes black on the card "Thanks for playing" with "Run
  again" (the fall card's layout; `Runner.ended`). All of it is in `Runner.ts` (`ending()`, `endPhase`, `endFlare`,
  `endQuake`) and `constants/ending.ts`; the stone does not move. Dev: the dev tools have a button "Simulate the end" (back to
  just before the arrival, from anywhere, as often as you like) and an "Ending" folder.
- **Touch screens are played sideways** (decided 2026-11-16): tilt balances, swipes jump and slide, a finger held in the middle
  runs faster (0.3 s; with tilt the outer 24% each side is where thumbs rest and does nothing; without tilt the outer third each side balances), and faint full-height columns (`hud/art/guide.ts`; a thin strip looked as if only it were touch-sensitive) say so for the first 5 seconds of play, once a visit (not on the cards: decided 2026-11-21), a tap carries on after the page was left; the choice of how to balance (asked once the game has loaded) starts the run by itself, once an iPhone has answered about its tilt (decided 2026-11-22); there is no pause gesture or button
  (`src/game/Touch.ts`, numbers in `constants/touch.ts`). Held upright, a plain-HTML picture asks to turn the phone (`src/rotate.ts`). The HUD
  shows drawn gestures instead of key caps there.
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
  - Flat: no curve. A bend like a curved screen was tried (Cyberpunk 2077's HUD as the reference) and dropped (2026-11-16) as not worth it.
  - Not built, on purpose: a pause button on the HUD (Esc is the pause).

### How the code is organised

Follow the layout already there (it follows the author's other games):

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
- **The game scales to the device** (`src/quality/`, numbers in `src/constants/quality.ts`, a phone-to-desktop profile plus a level
  that is measured behind the loading screen and steps down, and back up, with the frame rate). Desktop is the game as designed.
  Anything new that costs something per pixel, per vertex or in memory needs a level or profile that can turn it down; model
  pictures go through `shrinkTextures`; never change how the game plays to gain speed. After a change to how the sky, the
  serpent or the quality code draws, compare the picture with the one before (the clouds once vanished with no error).
  Phones start at level 0 (decided 2026-11-21: they care that it runs, not how it looks) and may climb to level 1, no higher (`ceiling` in the profile): the loading screen's calibration tries it once level 0 holds (`Calibrator`, about 1.5 s more, only while the measuring has taken under `CALIBRATION_UP_BEFORE`), and the in-game frame-rate watcher tries again after steady play (90 s later if the loading screen's try failed). A recent saved result is trusted and skips the measuring. Phones and tablets
  load a lighter head (`serpent-head-lite.glb`: pictures of 2048 and a smaller near mesh, made by `serpent_head.py` with
  `HEAD_TEXTURE=2048 HEAD_NEAR_TRIANGLES=80000`), desktops the full one. Phones and tablets also fetch copies of the models
  whose pictures are GPU-compressed (KTX2: `*-ktx.glb`, a quarter of the memory on the card; `compressedTextures` in the profile,
  `modelFor` in `game/loadModel.ts`; made from the JPEG models by `node tools/ktx/convert.mjs`, so **make them again whenever a
  model changes**); desktops keep the JPEG ones, and the reader's files are in `public/basis/` (copied from three's examples). A touch screen whose last visit was killed while it
  ran (a browser kills a page that uses too much memory, silently) plays safe for a week: the lowest profile (`quality/Crash.ts`).
  A frame that throws is only that frame lost; 30 in a row show the failed card with the error's words (`Game.frame`).
- **Constructor parameter properties** (`constructor(readonly x)`) must not be read in a field initializer of the same class:
  fields are defined first (`useDefineForClassFields`), so `x` is still undefined. Assign in the constructor body.
- **Headless browser runs** (software GL) use all of the maintainer's CPU: ask first, run one at a time at idle priority, and stop
  every process and server started when done.
- **Checking a visual change:** hold the run still with `?d=0.34&v=12&b=0.2` (time stops too, so two builds can be
  compared pixel for pixel). Add `&nohud` to hide the HUD for a clean picture of the world (a screenshot). For the README's looping
  picture, hold the run at `?d=0.12&v=13.5&b=0&nohud` and call `__loop(phase)` (0 to 1) from the console: the road slides one segment
  past, the runner takes two strides, the sky stays still, and the last frame leads back to the first (`src/debug/loop.ts`). A 1672 x 941 window is
  one to one with the HUD's artwork. Say what was looked at and what was not; a type check is not a look.
- **Models and art: choose Blender or three.js first, and say which and why.** Blender (scripts in
  `tools/blender/`, exported to `public/models/`) for things that need real modelling and that the player looks at,
  such as the hands, the serpent, big props; three.js for effects, things that change shape, and simple repeated
  things. Check that Blender is installed before relying on it. Textures: CC0 or cleared for commercial use only.
  **After a model is exported to `public/models/`, make its phone copy too:** `node tools/ktx/convert.mjs <name>` (for the
  segment, obstacles, hands or lite head; the sunglasses have no pictures). Phones and tablets load the `*-ktx.glb` copy, so
  a stale one would show the old model there while desktop shows the new one.
- **The test room is gone:** the serpent's body was wanted early (2026-11-15), so pieces are now built and
  tried on the serpent's back (`World.ts`, `Serpent.ts`): HUD, first-person body, run, sprint, dive, hands.

