import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";

import { folders, readComponents, type Command, type Context } from "./context.ts";
import { listFiles, readFiles, writeFiles, writeText } from "./files.ts";
import { isSafePath, rewriteImports, flattenText, SCRATCH_ALIAS, vendoredPath } from "./layout.ts";
import type { Item } from "./schemas.ts";

const OUTPUT_LIMIT = 64 * 1024 * 1024;
/** `git merge-file` exits with the number of conflicts, which it caps here; above is an error. */
const MOST_CONFLICTS = 127;

export class ToolError extends Error {
  public override readonly name = "ToolError";
}

/** Runs a command to completion and returns its exit status and output. */
function execute(
  [program, ...first]: Command,
  args: string[],
  cwd: string,
): [status: number | null, output: string, errors: string] {
  const result = spawnSync(program, [...first, ...args], {
    cwd,
    encoding: "utf8",
    maxBuffer: OUTPUT_LIMIT,
  });
  return [result.status, result.stdout, result.stderr];
}

/** Runs a command that has to succeed. */
function mustRun(command: Command, args: string[], cwd: string): void {
  const [status, output, errors] = execute(command, args, cwd);
  if (status !== 0) throw new ToolError(`${command.join(" ")} failed:\n${output}${errors}`);
}

/** Gives a task an empty folder under `upstream/.tmp` and removes it afterwards. */
function inScratch<TResult>(context: Context, task: (folder: string) => TResult): TResult {
  const parent = join(folders(context).upstream, ".tmp");
  mkdirSync(parent, { recursive: true });
  const folder = mkdtempSync(join(parent, "run-"));
  try {
    return task(folder);
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
}

/**
 * Turns downloaded items into the files that `shadcn add` would write, by running the installed
 * CLI on local copies inside an empty project. Nothing downloaded is executed. Returns content by
 * path under `src`.
 */
export function transformItems(context: Context, items: Item[]): Map<string, string> {
  if (items.length === 0) return new Map();
  const unsafe = items.flatMap((item) => item.files).find((file) => !isSafePath(file.path) || !isSafePath(file.target ?? ""));
  if (unsafe) throw new ToolError(`Refusing a path outside the project: ${unsafe.path}`);

  const components = readComponents(context);
  const aliases = Object.entries(components.aliases).map(([key, alias]): [string, string] => [
    key,
    alias.replace("@repo/ui/", SCRATCH_ALIAS),
  ]);

  return inScratch(context, (scratch) => {
    const project = join(scratch, "project");
    // `rsc: true` keeps each "use client" as the registry wrote it. With `false` the CLI removes
    // it from every other file, depending on the order of the items.
    const config = { ...components, rsc: true, aliases: Object.fromEntries(aliases) };
    writeText(join(project, "components.json"), JSON.stringify(config));
    writeText(join(project, "package.json"), '{ "name": "scratch", "private": true }');
    writeText(
      join(project, "tsconfig.json"),
      JSON.stringify({ compilerOptions: { paths: { [`${SCRATCH_ALIAS}*`]: ["./src/*"] } } }),
    );
    writeText(join(project, "src/styles/globals.css"), "");

    const inputs = items.map((item, index) => {
      const input = join(scratch, "items", `${index}.json`);
      // The CLI only needs files that this repository vendors.
      const files = item.files.filter((file) => vendoredPath(file));
      writeText(input, JSON.stringify({ ...item, files }));
      return input;
    });
    mustRun(context.shadcn, ["add", ...inputs, "-y", "-o", "-c", project], scratch);

    const source = join(project, "src");
    const written = readFiles(source, listFiles(source));
    written.delete("styles/globals.css");
    return new Map([...written].map(([path, code]) => [flattenText(path), rewriteImports(code)]));
  });
}

/** Formats files with the repository's formatter settings, keeping their relative paths. */
export function formatFiles(context: Context, files: Map<string, string>): Map<string, string> {
  if (files.size === 0) return new Map();
  return inScratch(context, (scratch) => {
    writeFiles(scratch, files);
    // `vp` runs only inside a package, and a folder with a manifest is one.
    writeText(join(scratch, "package.json"), '{ "name": "scratch", "private": true }');
    mustRun(
      context.formatter,
      [
        "-c",
        join(context.root, "vite.config.ts"),
        "--disable-nested-config",
        // The scratch folder is ignored by git and by the configuration on purpose.
        "--no-ignore=vcs,config",
        ".",
      ],
      scratch,
    );
    return readFiles(scratch, [...files.keys()]);
  });
}

export interface Merge {
  content: string;
  conflicted: boolean;
}

/** Three-way merge of one file: our edits and the upstream changes since `base`. */
export function mergeFile(context: Context, ours: string, base: string, theirs: string): Merge {
  return inScratch(context, (scratch) => {
    writeFiles(
      scratch,
      new Map([
        ["ours", ours],
        ["base", base],
        ["theirs", theirs],
      ]),
    );
    const labels = ["-L", "ours", "-L", "previous upstream", "-L", "new upstream"];
    const [status, content, errors] = execute(
      ["git", "merge-file", "-p", "--diff3"],
      [...labels, "ours", "base", "theirs"],
      scratch,
    );
    if (status === null || status > MOST_CONFLICTS) {
      throw new ToolError(`git merge-file failed: ${errors}`);
    }
    return { content, conflicted: status > 0 };
  });
}
