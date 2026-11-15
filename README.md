# Serpent's Spine

A first-person run along the spine of a colossal flying serpent, in the browser. Keep your balance and reach its head.

Built with three.js, TypeScript and Vite, with no UI framework: the HUD is drawn by three.js too. Open source under the MIT license.

**Status: early.** The HUD, the loading screen and the sky are in place: a dawn over a sea of clouds. The world is still a test room (a narrow walkway hung over the clouds), and the movement is a placeholder: you run forward on your own, speed up, slow down and lean.

## Controls

| Key | Action | Works yet? |
| --- | --- | --- |
| W | Accelerate | Yes |
| S | Slow / slide | Slows; no slide yet |
| A / D | Balance | Yes |
| Space | Jump | Not yet |
| Shift | Grab / hold | Not yet |
| Mouse | Look around (the head turns toward the cursor, as far as a head turns) | Yes |

## Development

Requires Node 20+ and npm 11+.

```sh
npm install
npm start        # dev server on http://localhost:5173, opened in the browser
npm run dev      # the same, without opening the browser
npm run build    # type-check and production build
npm run check    # Biome lint + format check
```

Dependencies are pinned to exact versions, and `.npmrc` refuses any package version published less than seven days ago.

## How the code is laid out

```
index.html          The loading screen (plain HTML, on screen before any script runs)
src/
  main.ts           Entry point: starts the game
  boot.ts           Moves the loading screen's bar and fades it out
  constants/        Every tunable number, one file per topic (run, world, sky, hud, boot)
  game/             The game itself
    Game.ts           Owns the renderer and the frame loop; ties the parts together
    Runner.ts         The player's run and the camera (placeholder movement)
    Head.ts           The head, turned by the cursor
    TestRoom.ts       The world, for now: a walkway with posts
    Input.ts          Which keys are held, and where the cursor is
    run.ts            The run's state (distance, speed, balance)
    types.ts
  sky/              The sky: a dawn over a sea of clouds
    Sky.ts            The dome behind everything; owns the bake, the live sea of clouds, the wisps, the shafts
    SkyBake.ts        Bakes the air and the far clouds into cube maps, a piece a frame, behind the loading screen
    Wisps.ts          Wisps of cloud streaming past close by
    SunShafts.ts      The sun's beams through the gaps in the clouds
    air.ts            The air's physics, shared by the shaders and the game
    seaNoise.ts       The tiling noise the sea of clouds and the wisps are shaped from
    shaders/          The GLSL for all of the above
  hud/              The HUD: a mask the player looks through, drawn by three.js
    Hud.ts            Builds the HUD and updates it each frame
    Layer.ts          One painted texture on a strip bent to the mask's curve
    Needle.ts         The balance dial's needle
    Glints.ts         The lights that move along the glass
    layout.ts         Fits the design to the real screen and bends it
    gl.ts             Shared shaders, materials, textures
    types.ts
    art/              The artwork, painted with the 2D canvas API
      draw.ts           Drawing helpers (curves, hairlines, gradients, lettering)
      marks.ts          Icons, the red diamond, the chevron bar
      top.ts            The wings and the brow
      dial.ts           The balance dial and its needle
      readouts.ts       Speed and distance
      corners.ts        The bottom corners
      hints.ts          The key hints along the left lip
      lights.ts         The glint sprite and the edges the glints ride
  i18n/             Player-visible text: t(), the English source, types
  debug/            Dev only: options from the address bar, and the dev tools panel
```

### How the HUD works

The HUD's artwork is designed for a 1672 x 941 screen and scaled to the real one. It is painted into textures with the 2D canvas API when the screen is laid out, and three.js draws each texture as one quad in a second pass over the world. Nothing is repainted per frame: a value is repainted only when the number it shows changes, the needle is one quad that turns, and the moving lights are sprites.

The mask is bent as if it were wrapped round the player's face, like a curved monitor: the middle of the screen keeps the design's size and everything grows toward the left and right edges. Each texture is drawn on a strip of columns that follows the bend (`src/hud/layout.ts`; the strength is `HUD_CURVE` in `src/constants/hud.ts`).

### How the sky works

The far sky is baked once, behind the loading screen, into two cube maps: the air (Rayleigh and Mie scattering, and ozone for the violet of dawn), and the clouds over it (towers of cumulus ray-marched as volumes, and high streaks of cirrus). It is baked a piece a frame so no frame stalls; afterwards it costs two texture lookups a pixel. The clouds are turned slowly round the player as they are drawn, so they drift while the air stays put, and the sun's disc and glare are drawn live, so they stay sharp.

The sea of clouds below the run is drawn live, in the dome's shader: each view ray is marched into a slab of billows (a height field built from a small tiling noise texture), lit by the low sun with soft shadows, and faded into the baked haze with distance. It is in world space, so it passes beneath the player and drifts in the wind. Wisps of cloud stream past close by: one instanced draw, kept round the player by the vertex shader.

The sun's beams are a screen pass: at a quarter of the screen's size, the sun's glow is drawn as the clouds and the world let it through, smeared outward from the sun, and added over the frame. Anything solid in front of the sun (later, the serpent) cuts its own beams.

The world is tone mapped like a camera (ACES); the HUD is not.

### Dev options

In a dev build (`npm start` or `npm run dev`), a **dev tools** panel sits at the top right, folded. The ` key (above Tab) shows and hides it; **Close** removes it altogether, to play with nothing in the way, and a reload brings it back. Its sliders change the game while it runs: the HUD's curve, the head's look, the sun, the exposure, the sun's beams, the drift of the far clouds, the sea of clouds, the wisps, the run's speeds and the camera. What you change is kept in your browser across reloads (the title says how many values differ from the code); **Copy changed values** puts them on the clipboard as `export const` lines to paste into `src/constants/`, and **Reset all** goes back to the code. It also holds the run still and shows the frame rate, draw calls and triangles. A production build does not contain it.

The address bar can also hold the run still: `?d=0.34&v=12&b=0.2` shows 34% distance, 12 m/s and a slight lean, with time stopped, so the picture is the same on every load. `?look=70,10` turns the camera 70 degrees right and 10 up, to look round the sky.
