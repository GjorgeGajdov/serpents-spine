/// <reference types="vite/client" />

/** True in dev builds only; dev tooling hides behind it (see vite.config.ts). */
declare const __DEBUG__: boolean;

/** The game's version, from git tags (scripts/version.mjs). */
declare const __APP_VERSION__: string;
