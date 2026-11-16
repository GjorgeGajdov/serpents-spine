# Serpent's Spine

A first-person run along the spine of a colossal stone serpent hanging in the sky, in the browser. Keep your balance and reach its head.

Built with three.js, TypeScript and Vite, with no UI framework: the HUD is drawn by three.js too. Open source under the MIT license.

**Status: early.** The HUD, the loading screen and the sky are in place: a low sun over a sea of clouds, which sets as you near the serpent's head. The serpent is in: an ancient statue of a serpent-dragon, weathered stone overgrown with moss and grass, hanging in the sky by no means anyone can see. It never moves. You run along its back, paved like an old mountain road, as it winds, rises and dips. Toward the end the winding dies away and the body sweeps round in one wide curve, climbing, to where its neck rears up and turns round: the head, a Chinese dragon's, looks back down the road at you, its amber eyes glowing brighter as you come, and at the end of the run your view turns up into them. You run forward on your own and can speed up (nothing slows you down), jump and slide, and must keep your balance: the faster you run, the shakier it gets, and if you lose it you fall off and start again from the tail. Rings to slide under and gaps to jump are on the road. Miss a slide (or jump into a ring) and you fall forward over it, head first, in a full turn: near the middle of the back you land on your feet on the far side, shaken and slowed; off to one side, it throws you over the edge. Run onto a gap (not in a jump) and you drop straight down into it, and the run starts again from the tail.

## Controls

The arrow keys work the same as W, A, S and D.

| Key | Action | Works yet? |
| --- | --- | --- |
| W / ↑ | Accelerate | Yes |
| S / ↓ | Slide: drop low for a moment, at full speed | Yes |
| A / D, ← / → | Balance: keep the needle in the middle. As you lean you drift toward that side of the serpent's round back, which tips you further; the faster you run, the harder it is; at either end you fall | Yes |
| Space | Jump | Yes |
| Esc | Pause; Esc or Enter carries on. Leaving the window pauses too | Yes |
| M | Mute or unmute the sound (or click the speaker button, bottom right); remembered for next time | Yes |
| Touch screen | Played sideways (held upright, it asks to be turned, and waits). Tilt to balance; swipe up to jump, down to slide; hold a finger down to run faster; tap with two fingers to pause, tap to carry on; tap the speaker to mute. Where the device cannot tell its tilt, hold the left or right edge of the screen to balance. On Android the first tap also goes full screen, locked sideways | Not yet tried on a real phone |
| Mouse | Look around (the head turns toward the cursor, as far as a head turns; the cursor is hidden in the built game) | Yes |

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

## Models

The serpent's body segment is built in Blender by a script (`tools/blender/serpent.py`) and exported to `public/models/serpent-segment.glb`. The segment is 16 m of real stone geometry: the road's setts (small, roughly squared stones, about 30 to 60 cm, like an old cobbled road's), each its own block with a flat top, a worn, rounded edge and knocked-off corners, laid in wandering rows with joints filled nearly to the top, rough kerb stones along both edges, and under them a bed of earth and moss, mossy verges, and broken, flat-shaded rock down the flanks and under the belly, with rocks hanging from it like a floating island's. The colours (weathered stone in many shades, moss on what faces the sky) are worked out in the script and baked with a fine relief into two texture sets, one for the paving and one for the body. It also builds the segment's far version, for the distance: the road as a flat strip with the paving baked onto it from above, and the rock with fewer rings along it. The segment tiles, so the game repeats it along the serpent. Its optional second argument renders a preview picture. The head is built by `tools/blender/serpent_head.py` (`public/models/serpent-head.glb`): a Chinese dragon (lóng) in weathered, mossy stone, its neck rearing from the end of the body (the road ends against its chest) and curving round to the right and back, so the head looks down the road at the runner. A long square snout with a ridged bridge, a broad nose with scrolled nostrils, a domed brow with the chimu lump, bulging eyes under heavy lids and flame-like brow tufts, cow's ears, deer antlers with tines, an open mouth with fangs and a curling tongue, long whiskers from the upper lip, a mane of carved locks fanning round the face and down the neck, and a beard. It is modelled as signed distances (`tools/blender/sdf.py`): the forms are blended smoothly into each other and carved (the mouth, the sockets, the nostrils), evaluated block by block on a sparse grid and meshed with OpenVDB (bundled with Blender), so the whole statue is one carved block. The dense carving (about 1.5 million faces) is baked onto a 150,000-triangle game mesh (colour, roughness, normals, with ambient occlusion in the colour), with a light 18,000-triangle version for the distance; the eyes are separate amber inlays with a slit pupil and a glow the game turns up. `preview <folder>` instead of the output path renders quick shape views. The obstacles are built by `tools/blender/obstacles.py` (`public/models/obstacles.glb`), as parts of the statue: the rib ring, a ring of carved stone round the whole body, resting on the belly and arching over the road, to slide under. It is masonry, wedge-shaped blocks with worn edges and joints, baked like the body (the baking is shared, in `tools/blender/stone_bake.py`). The same script builds the two broken faces of a gap (a 4 m stretch where the statue has broken away, to jump): each one's outline is the body's own cross-section at that point, so it meets the body without a seam, filled with fresh broken rock bulging into the gap, with broken setts on the lip. The game cuts the body away in its shader where a gap is. The player's arms are built by `tools/blender/arms.py` (`public/models/hands.glb`) from a MakeHuman body, generated in Blender by the MPFB add-on (what it generates is CC0): a fit man, his arms posed straight ahead and that pose made the rest pose, everything above the elbow cut away, the bones renamed for the game. He wears a compression top and fingerless running gloves, cut from the skin itself where they cover it and pushed a hair off it, so they hug it and bend with it: the sleeves end in a raised hem a centimetre wide at the wrist, and the gloves cover the hand and the first half of each finger, a stretch knit on the back and synthetic leather on the palm. Their materials are photo-scanned textures from ambientCG (CC0, in `tools/blender/textures/`), tinted dark. The game poses the arms from code.

To rebuild any of them (Blender 4.2 or later; a few seconds each, except the head, which carves and bakes for about twenty minutes):

```sh
blender -b --factory-startup --python tools/blender/serpent.py -- public/models/serpent-segment.glb [preview.png]
blender -b --factory-startup --python tools/blender/serpent_head.py -- export public/models/serpent-head.glb
blender -b --factory-startup --python tools/blender/obstacles.py -- public/models/obstacles.glb
blender -b --python tools/blender/arms.py -- public/models/hands.glb   # needs the MPFB extension (extensions.blender.org), so no --factory-startup
```

## Sounds

The sounds: the player's footsteps, a step each time a foot comes down (and a heavier one on landing from
a jump), each a little different in pitch and loudness; their breath, panting under the run, harder the faster they
go and held in a jump (a loop of "Panting Male" from "Vox Hominis" in the Sonniss bundle), with a sharp exhale
as they push off for a jump (cut from the same panting, so it is one voice); a scrape over gritty stone as they drop into a slide (the grit of "Tire Skids on Gravel" from "SoundBits -
Cars", Sonniss bundle, filtered to take out the car's rumble, from stretches with no tyre squeal); and the wind, high in the sky, always there,
louder the faster the run and rushing up in a fall; and a heavy body blow, played a little low, when a fall into a gap runs into its far broken face (one of the hits cut from "4 x Punch, Body 02" in "Cinematic Fight Vol. 1", in the Sonniss bundle). The wind is a seamless loop cut from "Extreme Winds Vol. 1" in the Sonniss GDC 2026
bundle (royalty-free, commercial use, no attribution). The footsteps are generated locally with Stable
Audio 3 in the owner's Audio Studio (job `audio-studio/jobs/serpents-spine-sfx.json`; Stability AI Community
License) and imported into `public/sfx/<sound>/`, with `public/sfx/manifest.json`, by
`node scripts/import-sfx.mjs`: each take is trimmed to the sound itself, made mono, levelled and faded out, and takes
that came out silent or with two hits in them are left out. More takes: run the job again in Audio Studio
(`py -m uv run audio-studio batch jobs/serpents-spine-sfx.json`), then the import.

The sound files in `public/sfx/` are not covered by the project's MIT license; each keeps its own. The wind, the breath, the jump effort, the slide and the hit are
from the Sonniss GDC 2026 bundle (its license allows use in personal and commercial projects without attribution,
but not selling the sounds on their own, claiming their authorship, or using them to train AI). The footsteps were
generated with Stable Audio 3 under the Stability AI Community License (free for commercial use below its revenue
threshold).

## How the code is laid out

```
index.html          The loading screen (plain HTML, on screen before any script runs)
public/models/      Models built in Blender (see Models)
public/sfx/         Sound effects (see Sounds)
tools/blender/      The Blender scripts that build them
scripts/            import-sfx.mjs: brings the sound takes in from Audio Studio
src/
  main.ts           Entry point: starts the game
  boot.ts           Moves the loading screen's bar and fades it out
  constants/        Every tunable number, one file per topic (run, world, sky, hud, audio, boot)
  audio/            Sound.ts: plays the sound effects (Web Audio)
  game/             The game itself
    Game.ts           Owns the renderer and the frame loop; ties the parts together
    Runner.ts         The player's run along the serpent's back, falls, and the camera
    Balance.ts        The balance: tipping, the wind's gusts and the back's curve against A and D
    Head.ts           The head, turned by the cursor
    Hands.ts          The player's hands: a runner's arm swing, balancing, flailing in a fall
    World.ts          The world: the serpent under the sky, lit by the sun and the sky
    Serpent.ts        The serpent's body: one segment repeated along its path, bent on the GPU
    SerpentHead.ts    The serpent's stone head, at the end of the body
    Obstacles.ts      The obstacles on its back: where they stand, drawn as instances
    shaders/          The GLSL that bends the segment to the path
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
  hud/              The HUD, drawn by three.js: floating read-outs
    Hud.ts            Builds the HUD and updates it each frame
    Layer.ts          One painted texture, shown as one quad
    Needle.ts         The balance dial's needle
    layout.ts         Fits the design to the real screen
    gl.ts             Shared shaders, materials, textures
    types.ts
    art/              The artwork, painted with the 2D canvas API
      draw.ts           Drawing helpers (hairlines, gradients, lettering, the dial's arc)
      marks.ts          Icons, the red diamond, the chevron bar
      top.ts            The top: a soft shade across it, the dial and the read-outs' labels
      dial.ts           The balance dial and its needle
      readouts.ts       Speed and distance
      hints.ts          The key hints in the bottom-left corner
  i18n/             Player-visible text: t(), the English source, types
  debug/            Dev only: options from the address bar, and the dev tools panel
```

### How the HUD works

The HUD's artwork is designed for a 1672 x 941 screen and scaled to the real one. It is painted into textures with the 2D canvas API when the screen is laid out, and three.js draws each texture as one quad in a second pass over the world. Nothing is repainted per frame: a value is repainted only when the number it shows changes, and the needle is one quad that turns.

There is no mask or frame: the read-outs float over the world, and one soft shade darkens the top of the screen from edge to edge so the dial and the read-outs there stay readable against a bright sky; a soft oval shade sits behind the key hints. One scale fits the design to the screen: the top is centred, and the key hints hug the bottom-left corner (`src/hud/layout.ts`).

### How the sky works

The far sky is baked into cube maps a piece a frame, so no frame stalls: the air (Rayleigh and Mie scattering, and ozone for the violet of the low sun), and the clouds over it (towers of cumulus ray-marched as volumes, and high streaks of cirrus). Drawing it costs a few texture lookups a pixel. The clouds are turned slowly round the player as they are drawn, so they drift while the air stays put, and the sun's disc and glare are drawn live, so they stay sharp.

The sun sets over the run: it sinks steadily with the distance run, so the sunset is spread over the whole run, touches the horizon about two thirds of the way and slips behind the sea of clouds, leaving a pink and violet afterglow at the head (it stops there, before the dark). The air is baked again, a small face a frame, whenever the sun has moved. The clouds are baked twice, lit by the start's sun (behind the loading screen) and by dusk's afterglow (in thin slices while playing); the sky shows the start's clouds dimmed and reddened by the sunlight that still gets through, fading into dusk's. The sea of clouds, the wisps and the beams follow the light down, and the exposure rises as an eye adapts.

The sea of clouds below the run is drawn live, in the dome's shader: each view ray is marched into a slab of billows (a height field built from a small tiling noise texture), lit by the low sun with soft shadows, and faded into the baked haze with distance. It is in world space, so it passes beneath the player and drifts in the wind. Wisps of cloud stream past close by: one instanced draw, kept round the player by the vertex shader.

The sun's beams are a screen pass: at a quarter of the screen's size, the sun's glow is drawn as the clouds and the world let it through, smeared outward from the sun, and added over the frame. Anything solid in front of the sun (later, the serpent) cuts its own beams.

The world is tone mapped like a camera (ACES); the HUD is not.

### How the serpent works

One 16 m segment of body comes from Blender, in two versions: near, with every sett and kerb a block of its own (about 60,000 triangles), and far, with the road a flat strip that has the near paving baked onto it and the rock with fewer rings (about 3,000). The near version is drawn from just behind the player to 48 m ahead (`SERPENT_NEAR`), the far one beyond, so a segment turns into real stones as the player comes up to it: over the last 16 m before that (`SERPENT_NEAR_FADE`) both are drawn, the stones dissolving in pixel by pixel as the flat picture dissolves out, so there is no line where they change. The game draws each version many times in one draw call per material, each copy standing for the next stretch of the serpent, and the vertex shader bends every vertex onto the serpent's path: a centre line that winds left and right and rises and dips, made of waves of different lengths so it never repeats in an obvious rhythm, then calms and sweeps round in one wide climbing curve to the head (`SERPENT_CURVE_*`). The back stays level across. The serpent is stone and never moves, so the body is the same on every run. Only the stretch round the player is drawn (about 650 m); its far end dissolves away and the rest fades into the haze. The camera rides the same path, computed the same way in TypeScript. The serpent is lit by the sun (a directional light following the setting sun) and by the sky, whose baked air is turned into the scene's environment each time it is baked again, so the stone and the moss follow the sunset too.

### Dev options

In a dev build (`npm start` or `npm run dev`), a **dev tools** panel sits at the top right, folded. The ` key (above Tab) shows and hides it; **Close** removes it altogether, to play with nothing in the way, and a reload brings it back. Its sliders change the game while it runs: the distance along the run (and so the sunset), the head's look, the sun, the exposure, the sun's beams, the drift of the far clouds, the sea of clouds, the wisps, the run's speeds and the camera. What you change is kept in your browser across reloads (the title says how many values differ from the code); **Copy changed values** puts them on the clipboard as `export const` lines to paste into `src/constants/`, and **Reset all** goes back to the code. It also holds the run still and shows the frame rate, draw calls and triangles. A production build does not contain it.

The address bar can also hold the run still: `?d=0.34&v=12&b=0.2` shows 34% distance, 12 m/s and a slight lean, with time stopped, so the picture is the same on every load (`?d=0.65` shows the sun on the horizon, `?d=1` the afterglow; the dusk clouds finish baking a few seconds after load). `?look=70,10` turns the camera 70 degrees right and 10 up, to look round the sky.
