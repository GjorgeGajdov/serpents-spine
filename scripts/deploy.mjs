// The maintainer's deploy: copies in the private sounds, builds, and publishes to serpent.gjorgegajdov.com.
//   npm run deploy
// It only works on the maintainer's machine: it needs the private assets (../private-assets, see scripts/README.md) and a
// Cloudflare login to the game's account. Without the assets it stops, so the live game never loses its sounds.
// Each deploy gets the next version (1.0.0, 1.0.1, ...) and, once it has worked, a git tag for it, pushed to GitHub. A deploy
// with uncommitted changes gets no tag: its version ends in -dirty, so the live game says it doesn't match any commit.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildVersion, isDirty, nextVersion, tagOnHead } from "./version.mjs";

/** Pinned like every other dependency; run through npx so the public repo doesn't install it. */
const WRANGLER = "wrangler@4.156.2";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const assets = path.resolve(
  process.env.PRIVATE_ASSETS ?? path.join(root, "..", "private-assets"),
  "serpents-spine",
);
if (!fs.existsSync(assets)) {
  console.error(
    `No private assets at ${assets}: not deploying (the live game would lose the Sonniss sounds).`,
  );
  process.exit(1);
}

function run(command) {
  console.log(`> ${command}`);
  const r = spawnSync(command, { cwd: root, stdio: "inherit", shell: true });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
const dirty = isDirty();
// A commit deployed again keeps its tag's version; a new one gets the next.
const version = dirty ? buildVersion() : (tagOnHead() ?? nextVersion());
const tag = dirty || tagOnHead() ? null : `v${version}`;
process.env.SS_VERSION = version;
console.log(
  `Deploying v${version}${dirty ? " (uncommitted changes: no tag)" : ""}`,
);

run("npm run assets");
run("npm run build");
run(`npx --yes ${WRANGLER} deploy`);
if (tag) {
  run(`git tag ${tag}`);
  run(`git push origin ${tag}`);
}
console.log(`Live: v${version}`);
