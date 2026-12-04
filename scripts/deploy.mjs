// The maintainer's deploy: copies in the private sounds, builds, and publishes to serpent.gjorgegajdov.com.
//   npm run deploy
// It only works on the maintainer's machine: it needs the private assets (../private-assets, see scripts/README.md) and a
// Cloudflare login to the game's account. Without the assets it stops, so the live game never loses its sounds.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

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
run("npm run assets");
run("npm run build");
run(`npx --yes ${WRANGLER} deploy`);
