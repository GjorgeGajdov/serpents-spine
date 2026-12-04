// The game's version, from git tags (`v1.0.3`); package.json's stays 0.0.0. `npm run deploy` makes a tag for each deploy.
//   a commit with a tag      -> 1.0.3
//   3 commits after it       -> 1.0.3-3-gabc1234
//   uncommitted changes      -> ...-dirty
//   no tag yet               -> 0.0.0-dev.abc1234
//   no git                   -> 0.0.0-dev
// SS_VERSION overrides it (the deploy sets it: the tag is made only once the deploy has worked).
import { execFileSync } from "node:child_process";

const TAG_PATTERN = "v[0-9]*";

function git(...args) {
  return execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
}

export function buildVersion() {
  if (process.env.SS_VERSION) return process.env.SS_VERSION;
  try {
    return git("describe", "--tags", "--match", TAG_PATTERN, "--dirty").replace(
      /^v/,
      "",
    );
  } catch {
    try {
      return `0.0.0-dev.${git("rev-parse", "--short", "HEAD")}`;
    } catch {
      return "0.0.0-dev";
    }
  }
}

/** The version the next deploy gets: the last tag's, one up in its last number, or 1.0.0 for the first. */
export function nextVersion() {
  let last;
  try {
    last = git(
      "describe",
      "--tags",
      "--abbrev=0",
      "--match",
      TAG_PATTERN,
    ).replace(/^v/, "");
  } catch {
    return "1.0.0";
  }
  const [major, minor, patch] = last.split(".").map(Number);
  return `${major}.${minor}.${patch + 1}`;
}

/** The release tag on the commit checked out, if it has one (a second deploy of the same commit keeps its version). */
export function tagOnHead() {
  try {
    return git(
      "describe",
      "--tags",
      "--exact-match",
      "--match",
      TAG_PATTERN,
      "HEAD",
    ).replace(/^v/, "");
  } catch {
    return null;
  }
}

/** Whether tracked files have changes that are not committed. */
export function isDirty() {
  return git("status", "--porcelain", "--untracked-files=no") !== "";
}
