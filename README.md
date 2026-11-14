# Serpent's Spine

A first-person run along the spine of a colossal flying serpent, in the browser. Keep your balance and reach its head.

Built with three.js, TypeScript and Vite, with no UI framework: the HUD is drawn by three.js too. Open source under the MIT license.

**Status: early.** The HUD and the loading screen are in place. The world is still a test room (a grid floor under a sunrise sky), and the movement is a placeholder: you run forward on your own, speed up, slow down and lean.

## Controls

| Key | Action | Works yet? |
| --- | --- | --- |
| W | Accelerate | Yes |
| S | Slow / slide | Slows; no slide yet |
| A / D | Balance | Yes |
| Space | Jump | Not yet |
| Shift | Grab / hold | Not yet |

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
  constants/        Every tunable number, one file per topic (run, world, hud, boot)
  game/             The game itself
    Game.ts           Owns the renderer and the frame loop; ties the parts together
    Runner.ts         The player's run and the camera (placeholder movement)
    TestRoom.ts       The world, for now: grid, pylons, sky
    Input.ts          Which keys are held
    run.ts            The run's state (distance, speed, balance)
    types.ts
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
  debug/            Dev-only options read from the address bar
```

### How the HUD works

The HUD's artwork is designed for a 1672 x 941 screen and scaled to the real one. It is painted into textures with the 2D canvas API when the screen is laid out, and three.js draws each texture as one quad in a second pass over the world. Nothing is repainted per frame: a value is repainted only when the number it shows changes, the needle is one quad that turns, and the moving lights are sprites.

The mask is bent as if it were wrapped round the player's face, like a curved monitor: the middle of the screen keeps the design's size and everything grows toward the left and right edges. Each texture is drawn on a strip of columns that follows the bend (`src/hud/layout.ts`; the strength is `HUD_CURVE` in `src/constants/hud.ts`).

### Dev options

In a dev build, the address bar can hold the run still: `?d=0.34&v=12&b=0.2` shows 34% distance, 12 m/s and a slight lean, with time stopped, so the picture is the same on every load.
