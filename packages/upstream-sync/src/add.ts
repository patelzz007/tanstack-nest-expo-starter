import { spawnSync } from "node:child_process";
import { cpSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";

import { folders, type Context } from "./context.ts";
import { listFiles, readFiles, writeText } from "./files.ts";
import { flattenText } from "./layout.ts";
import { record, type RecordReport } from "./record.ts";
import { ToolError } from "./tools.ts";

/** Moves a folder's contents over another, replacing files that are already there. */
function move(from: string, to: string): void {
  if (!existsSync(from)) return;
  cpSync(from, to, { recursive: true, force: true });
  rmSync(from, { recursive: true });
}

/**
 * The shadcn CLI writes ReUI items to `components/reui` and logos to `components/ui/svgs`. This
 * moves both into `components/` (ReUI versions win) and rewrites the imports.
 */
export function flatten(src: string): void {
  const components = join(src, "components");
  move(join(components, "reui"), components);
  move(join(components, "ui", "svgs"), join(components, "svgs"));
  rmSync(join(components, "ui"), { recursive: true, force: true });

  for (const [path, code] of readFiles(src, listFiles(src))) {
    const next = flattenText(code);
    if (next !== code) writeText(join(src, path), next);
  }
}

/**
 * Installs registry items into the UI package, then records the upstream copy of every file the
 * install created or changed, so that the first update has a base to merge from.
 */
export async function add(context: Context, items: string[]): Promise<RecordReport> {
  const { ui, src } = folders(context);
  const before = readFiles(src, listFiles(src));
  const [program, ...args] = context.shadcn;
  const { status } = spawnSync(program, [...args, "add", ...items], { cwd: ui, stdio: "inherit" });
  if (status !== 0) throw new ToolError("shadcn add failed");

  flatten(src);
  const after = readFiles(src, listFiles(src));
  const changed = [...after].filter(([path, code]) => before.get(path) !== code);

  return record(
    context,
    changed.map(([path]) => path),
  );
}
