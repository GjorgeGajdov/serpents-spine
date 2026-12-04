# Scripts

`import-sfx.mjs` prepares the game's sound files in `public/sfx/` (and `manifest.json`) from source recordings and generated
takes: it trims, levels and fades them and encodes the wind loop. You do not need it to run the game: the finished sounds are
committed, except the Sonniss ones (below, with how to make them).

The ending's music (`public/sfx/music/ending.mp3`) is streamed, not in the manifest, and was added by hand. So were the two roars (`public/sfx/roar/` and `public/sfx/roar-low/`, in the manifest): the best of 18 takes of a deep "colossal dragon roar" prompt, cut to 4 s, mono, levelled and faded out with ffmpeg.

## Sound sources and licenses

| Sound | Source |
| --- | --- |
| Footsteps, the dragon's roar at the end | Generated with Stable Audio 3 (Stability AI Community License) |
| Breath, jump effort, slide, wind, hit | Recordings from the [Sonniss GDC 2026 bundle](https://sonniss.com/gameaudiogdc/), **not in this repo** (below) |
| Music at the end of the run | One triumphant Chinese-style piece generated with Stable Audio 3 (Stability AI Community License), in `public/sfx/music/` |

The sound files in `public/sfx/` are **not** covered by the project's MIT license; each keeps its own. The Sonniss recordings may be
used in personal and commercial projects without attribution, but not sold on their own, claimed as your own work, or used to
train AI. The generated footsteps, roars and the ending's music are under the Stability AI Community License (free for commercial use below its
revenue threshold). The music is AI-generated: say so where a store asks for it.

## The sounds that are not in this repo

The Sonniss sounds (`public/sfx/breath/`, `jump-effort/`, `slide/`, `wind/`, `wall-hit/`) are git-ignored. GitHub's terms let it
train AI on public repos, and the bundle's license forbids that, so Sonniss asked for them to be left out (2026-12-03). The
game, with them in it, is fine.

- **Without them** the game runs and leaves those sounds out (one console warning).
- **To make them yourself**, from the bundle (they come out identical to the game's):
  1. Download the [Sonniss GDC 2026 bundle](https://sonniss.com/gameaudiogdc/) and unzip it. The game uses four of its
     recordings:

     | Recording in the bundle | Becomes |
     | --- | --- |
     | `SoundBits - Vox Hominis - Human Effort Voices/HMNBrth_Panting Male 02 04_SNDBTS_VH.wav` | the breath loop and the jump efforts |
     | `344 Audio - Cinematic Fight Vol. 1/FGHTImpt_4 x Punch, Body 02_344 Audio_Cinematic Fight Vol 1.wav` | the wall hits |
     | `SoundBits - Cars - Mad Mustang Mercury/VEHSkid_Tire Skids on Gravel 15 06_SNDBTS_CRS-MMM.wav` | the slides |
     | `344 Audio - Extreme Winds Vol. 1/WINDDsgn_EXT, Eye Of The Storm_344 Audio_Extreme Winds Vol 1.wav` | the wind loop |

  2. Install [ffmpeg](https://ffmpeg.org/download.html), or give its path in `FFMPEG`.
  3. From the project's folder, point `SONNISS` at the unzipped bundle and run the script:

     ```sh
     SONNISS="path/to/the/bundle" node scripts/import-sfx.mjs          # macOS, Linux, Git Bash
     $env:SONNISS="path\to\the\bundle"; node scripts/import-sfx.mjs    # Windows PowerShell
     ```

     It writes the five folders into `public/sfx/`, where the game finds them. The other sounds are left as they are.
- **The maintainer** keeps them in a private repo cloned next to this one (`../private-assets`); `npm run assets`
  (`assets.mjs`) copies them in. Another folder can be given in `PRIVATE_ASSETS`.

## Deploying

`npm run deploy` (`deploy.mjs`) is the maintainer's deploy to serpent.gjorgegajdov.com: it copies the private sounds in, builds,
and publishes with Cloudflare's wrangler. It needs the private assets and a login to the game's Cloudflare account, so it does
nothing on anyone else's machine; without the assets it stops before building. The site is not built from GitHub: a build there
would leave the Sonniss sounds out.

Each deploy gets the next version (1.0.0, then 1.0.1, ...) and, once it is live, a git tag for it (`v1.0.0`), pushed to GitHub.
The version (`version.mjs`, from the tags) shows faint in the loading screen's bottom-right corner and in the console. A deploy
of uncommitted changes gets no tag and a version ending in `-dirty`; a local build between deploys shows how far it is from the
last one (`1.0.0-3-gabc1234`).
