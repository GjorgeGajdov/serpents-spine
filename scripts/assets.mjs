// Copies the maintainer's private sound files into public/ (git-ignored there; see scripts/README.md).
// They come from a private repo cloned next to this one, or from the folder in PRIVATE_ASSETS:
//   node scripts/assets.mjs        (npm run assets)
// Without it the game still runs: the sounds that are missing are left out.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.resolve(
  process.env.PRIVATE_ASSETS ?? path.join(root, "..", "private-assets"),
  "serpents-spine",
  "public",
);

if (!fs.existsSync(source)) {
  console.log(
    `No private assets at ${source}: skipped (the game runs without them).`,
  );
  process.exit(0);
}
fs.cpSync(source, path.join(root, "public"), { recursive: true });
console.log(`Copied the private assets from ${source} into public/.`);
