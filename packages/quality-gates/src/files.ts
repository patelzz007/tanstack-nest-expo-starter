import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

/** Every file that git tracks or would add, relative to the root, that is still on disk. */
export function listFiles(root: string): string[] {
  const listing = execFileSync("git", ["ls-files", "-z", "-co", "--exclude-standard"], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });

  // A file deleted but not yet staged is still listed.
  return listing.split("\0").filter((file) => file !== "" && existsSync(join(root, file)));
}
