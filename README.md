<h1 align="center"><img src="docs/run.png" alt="Serpent's Spine: a looping first-person run along the cobbled back of a stone serpent, above a sea of clouds at sunrise." width="100%"></h1>

Run along the back of a giant stone serpent, high above the clouds. Keep your balance, jump the gaps, and reach its head.

**Play it in your browser: [serpent.gjorgegajdov.com](https://serpent.gjorgegajdov.com)**

Built with three.js, TypeScript and Vite, with no UI framework: the HUD is drawn by three.js too. Open source under the MIT license.

**Status: complete and playable, start to finish.** You run along the back of an ancient stone serpent-dragon, a road of
small worn stones that winds, rises and dips, to where its dragon's head looks back down the road at you, as a low sun sets over a
sea of clouds. Run, jump and slide, and keep your balance: the faster you run, the shakier it gets, and if you lose it you fall and
start again from the tail. Rings of stone to slide under and gaps in the body to jump are on the road; hit a ring and you are
stopped dead, fall back, and the screen goes dark. Reach the head and stand before it: its eyes flare, the ground shakes, and you are thrown off backward, looking up at the dragon, to a "Thanks for playing" card. The run is 1500 metres, a little over three minutes at an easy pace.

## Controls

The arrow keys work the same as W, A, S and D.

| Key | Action |
| --- | --- |
| W / ↑ | Accelerate |
| S / ↓ | Slide: drop low for a moment, at full speed |
| A / D, ← / → | Balance: keep the needle in the middle; the faster you run, the harder it is; at either end you fall |
| Space | Jump |
| Esc | Pause; Esc or Enter carries on. Leaving the window pauses too |
| Enter / Space | After a fall: try again (or tap on a touch screen) |
| M | Mute or unmute the sound (or click the speaker button, bottom right) |
| G | Put the sunglasses on or take them off with your right hand (or click or tap the button above the speaker), even in a jump, a slide or a fall; they come off by themselves as you reach the head |
| Touch screen | Played sideways: tilt to balance (where the phone reports its tilt; otherwise hold a finger at the left or right edge of the screen); swipe up to jump, down to slide; hold a finger down to run faster. There is no pause on a touch screen. Tried on an iPhone |
| Mouse | Look around (the head turns toward the cursor) |

## Development

Requires Node 20+ and npm 11+.

```sh
npm install
npm start        # dev server on http://localhost:5173, opened in the browser
npm run dev      # the same, without opening the browser
npm run build    # type-check and production build
npm run check    # Biome lint + format check
npm run assets   # copy in the sounds this repo can't hold, from the maintainer's private repo (skipped without it)
npm run deploy   # the maintainer's deploy to the live site (needs the private sounds and the Cloudflare login)
```

Dependencies are pinned to exact versions, and `.npmrc` refuses any package version published less than seven days ago. In a
dev build a tuning panel (the backtick key, above Tab) changes the game while it runs, and the address bar can hold the run still, for example
`?d=0.34&v=12&b=0.2` (distance, speed, lean); add `&nohud` to hide the HUD for a clean picture of the world.

## Models and sounds

The models (the serpent's body and head, the obstacles, the player's arms, the sunglasses) are generated with Blender scripts and committed as
`public/models/*.glb`; Blender is an offline tool, not part of the game, and you do not need it to run or change the game (see
[tools/blender/README.md](tools/blender/README.md)); they were built with Blender 5.2.2 (other versions are untested). Phones and tablets load copies of the models whose pictures are GPU-compressed
(`*-ktx.glb`, a quarter of the memory on the graphics card), made from the others by [tools/ktx/convert.mjs](tools/ktx/convert.mjs): run it again
after changing a model. The sound effects in `public/sfx/` are made from licensed recordings and
generated sounds (see [scripts/README.md](scripts/README.md)).

**The sound files are not covered by the project's MIT license; each keeps its own.**

**Some sounds are not in this repo.** The breath, jump effort, slide, wind and wall-hit sounds are edited from the
[Sonniss GDC 2026 bundle](https://sonniss.com/gameaudiogdc/), whose license doesn't allow them in a public repo. The game runs
without them and leaves those sounds out. To add them, download the bundle and run one script on it: the steps are in
[scripts/README.md](scripts/README.md#the-sounds-that-are-not-in-this-repo).

## How it is organised

```
src/
  game/       The run, the serpent, the obstacles, the hands, the camera: ties everything together in Game.ts
  sky/        The sky: a low sun over a sea of clouds
  hud/        The HUD, drawn by three.js
  quality/    Fits what is drawn to the device (see below)
  audio/      Sound effects (Web Audio)
  constants/  Every tunable number, one file per topic
  i18n/       Player-visible text
  debug/      Dev-only tools (not in the production build)
public/       Models and sounds
tools/blender/  The model-building scripts
tools/ktx/      Makes the phone's GPU-compressed copies of the models
```

## Performance

The game is one build for every device and adapts how much it draws to hold a smooth frame rate. It never changes how the game
plays, only how much is drawn.

- **A profile and a level.** At start it picks a profile (phone, tablet, desktop, or a software renderer) from what the browser
  reports. A level from 3 (the full picture) down to 0 then sets what can change at once: how many pixels are drawn, how detailed
  the sea of clouds is, the sun's beams, and how far ahead the serpent is drawn. Desktop starts at the full picture.
- **What it measures.** The length of recent frames: the median over about 90 frames, compared with a limit for the kind of device.
  A few slow frames (a hitch, a tab switch) do not count.
- **Behind the loading screen.** The real scene is drawn and timed at the starting level, and the level goes down until the frames
  hold. The result is remembered for two weeks, so a return visit skips the test.
- **While you play.** If frames stay slow, the level steps down. After about 20 seconds of smooth play it tries the level above again, so a machine
  that was only busy for a moment is not held back, and backs off if that does not hold.

The numbers (the profiles, the levels and the limits) are in `src/constants/quality.ts`.

## Loading

The loading screen is plain HTML, so it is up before any script runs, and its bar shows real progress: the code arriving, the models
downloading, the sky being baked and the device being measured. The serpent's head, the largest file and only needed at the very end
of the run, is fetched in the background once the run has begun, and the built page tells the browser about the fonts and the
startup models up front so they download early. The details are in the comments in `src/boot.ts`, `src/game/SerpentHead.ts` and
`vite.config.ts`.

The GitHub mark on the pause card is from GitHub's [Octicons](https://github.com/primer/octicons) (MIT license).

The lettering of the loading screen and the HUD is Chakra Petch, by Cadson Demak, under the [SIL Open Font License 1.1](https://openfontlicense.org), served through [Fontsource](https://fontsource.org/fonts/chakra-petch).
