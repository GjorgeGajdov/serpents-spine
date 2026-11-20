---
name: keep-it-fast
description: "Performance rules for Serpent's Spine (three.js in the browser): lights, draw calls, instancing, textures, per-frame code, and the interface. Use before adding or changing a light, material, model, effect, anything that runs every frame, or the HUD."
---

# Keeping the game fast

Draw calls, lights and pixels cost more in a browser than triangles do.

## Rules

- **Never give a model, prop or effect a light of its own, and never hide a light or the group that holds it.** The number
  of lights is part of every lit material's shader: a light that comes and goes recompiles every material (a freeze).
  Switch a light off with `intensity = 0`. A glow is an emissive material or an additive sprite.
- **Anything repeated is one `InstancedMesh`; anything still is merged per material.** Share materials; reuse geometry.
- **Small things do not cast shadows** (each caster is drawn again). Use a blob or baked shading.
- **Effects and particles are built once and reused.** Nothing is created or compiled at the moment it is needed
  (prewarm behind the loading screen).
- **Nothing is allocated in an update:** no `new Vector3`, `Color`, array or object, no `filter`, `map` or spread on a list
  each frame. Use a scratch value at the top of the file and mutate in place.
- **Cap the pixel ratio** (`Math.min(devicePixelRatio, 2)`) and let the quality level (`src/quality`) lower it further when the frame rate needs it.
- **Quality levels** (`src/constants/quality.ts`, `src/quality/`): a new draw that is not cheap needs a level that turns it down or
  off (pixels, steps, an effect), and a new model's pictures go through `shrinkTextures` with a size per device profile. The
  device is measured behind the loading screen and watched while it runs; nothing here may change how the game plays.
- **The world's shaders** keep to the body's haze and mask rules, and avoid `discard` (it turns off early depth testing on phone GPUs).
- **Textures are most of a model's size.** Keep them small, share them, and use CC0 or cleared-for-commercial-use only.
- **Models:** pick Blender or three.js first and say which (see `CLAUDE.md`). Mind triangle and draw-call budgets.
- **The HUD** (`src/hud/`, drawn by three.js):
  - The artwork is painted into textures when it is laid out (start, resize, fonts loaded), never per frame. A value
    is repainted only when the number shown changes (a whole percent, a whole second).
  - Per frame it only turns the needle and moves the glint sprites: no allocation, no canvas work, no new textures.
  - Keep it to a few quads. Each layer covers only its own strip or corner, never the whole screen, so the blended
    area stays small. No extra render targets or full-screen passes for the HUD.
  - A new moving light is another sprite on the shared glint texture, not a new texture or shader.
- **The loading screen** (`index.html`): plain HTML; only `transform` and `opacity` change, no blur.
- Dev-only measuring or tuning code stays behind `__DEBUG__`.

## When optimising

One fix at a time, one-time fixes first. Measure before and after, and keep the look unless the user agrees to change it.
