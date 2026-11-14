# Serpent's Spine: Project Notes

Open-source browser game (promo project): first-person run along the spine of a flying dragon,
five minutes, three.js + React + TypeScript + Vite. Same stack and conventions as Dust to Life
and Unwielded.

## Rules

- **`specs/` is local only** and git-ignored (mockups and design notes). Read it for design, never commit it.
- **Vanilla three.js**, no React Three Fiber. React is for the HUD and menus; the game loop lives in `src/game/`.
- **Pinned versions**: exact versions only (`.npmrc` has `save-exact` and `min-release-age`).
- **Dev-only code behind `__DEBUG__`** so production builds don't ship it.
- **Web only**: no Electron.
- Run `npm run check` and `npm run build` before committing.
