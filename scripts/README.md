# Scripts

`import-sfx.mjs` prepares the game's sound files in `public/sfx/` (and `manifest.json`) from source recordings and generated
takes: it trims, levels and fades them and encodes the wind loop. You do not need it to run the game, since the finished sounds are
committed. Its header says how to run it.

The ending's music (`public/sfx/music/ending.mp3`) is streamed, not in the manifest, and was added by hand.

## Sound sources and licenses

| Sound | Source |
| --- | --- |
| Footsteps | Generated with Stable Audio 3 (Stability AI Community License) |
| Breath, jump effort, slide, wind, hit | Recordings from the Sonniss GDC 2026 bundle |
| Music at the end of the run | One triumphant Chinese-style piece generated with Stable Audio 3 (Stability AI Community License), in `public/sfx/music/` |

The sound files in `public/sfx/` are **not** covered by the project's MIT license; each keeps its own. The Sonniss recordings may be
used in personal and commercial projects without attribution, but not sold on their own, claimed as your own work, or used to
train AI. The generated footsteps and the ending's music are under the Stability AI Community License (free for commercial use below its
revenue threshold). The music is AI-generated: say so where a store asks for it.
