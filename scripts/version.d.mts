// Types for version.mjs, so vite.config.ts can import it.
export function buildVersion(): string;
export function nextVersion(): string;
export function tagOnHead(): string | null;
export function isDirty(): boolean;
