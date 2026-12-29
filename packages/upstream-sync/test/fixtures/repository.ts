import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { Context } from "../../src/context.ts";
import { readText, writeText } from "../../src/files.ts";
import { RegistryNameSchema, type Item, type RegistryName } from "../../src/schemas.ts";

const REPOSITORY = join(import.meta.dirname, "../../../..");

const URLS: Record<RegistryName, string> = {
  reui: "https://reui.test/{style}/{name}.json",
  shadcn: "https://ui.shadcn.com/r/styles/{style}/{name}.json",
  svgl: "https://svgl.test/{name}.json",
};

export interface Repository {
  context: Context;
  lines: string[];
  /** Publishes what each registry offers from now on. */
  publish: (items: Partial<Record<RegistryName, Item[]>>) => void;
  write: (path: string, content: string) => void;
  read: (path: string) => string | undefined;
  remove: () => void;
}

/** A registry item with one file per entry of `files`, which maps targets to content. */
export function item(name: string, files: Record<string, string>): Item {
  return {
    name,
    type: "registry:ui",
    files: Object.entries(files).map(([target, content]) => ({
      path: target.split("/").at(-1) ?? target,
      type: "registry:ui",
      target,
      content,
    })),
  };
}

/** A temporary checkout with the real formatter and git, a fake shadcn CLI and fake registries. */
export function createRepository(): Repository {
  const root = mkdtempSync(join(tmpdir(), "upstream-"));
  const published = new Map<string, string>();
  const lines: string[] = [];
  const write = (path: string, content: string): void => writeText(join(root, path), content);

  execFileSync("git", ["init", "-q"], { cwd: root });
  write(".gitignore", "packages/ui/upstream/.tmp/\n");
  write("vite.config.ts", 'export default { fmt: { singleQuote: true, ignorePatterns: ["packages/ui/upstream/**"] } };\n');
  write(
    "packages/ui/components.json",
    JSON.stringify({
      style: "base",
      aliases: { components: "@repo/ui/components" },
      registries: { "@reui": URLS.reui, "@svgl": URLS.svgl },
    }),
  );

  const context: Context = {
    root,
    http: {
      fetch: async (url) => {
        const body = published.get(url);
        return body === undefined ? new Response("", { status: 404 }) : new Response(body);
      },
      sleep: async () => undefined,
    },
    shadcn: [process.execPath, join(import.meta.dirname, "shadcn.ts")],
    formatter: [process.execPath, join(REPOSITORY, "node_modules/vite-plus/bin/vp"), "fmt"],
    log: (line) => lines.push(line),
  };

  return {
    context,
    lines,
    write,
    publish: (items) => {
      published.clear();
      for (const registry of RegistryNameSchema.options) {
        const template = URLS[registry];
        const offered = items[registry];
        const url = template.replace("{style}", "base");
        published.set(url.replace("{name}", "registry"), JSON.stringify({ items: offered ?? [] }));
        for (const entry of offered ?? []) {
          published.set(url.replace("{name}", entry.name), JSON.stringify(entry));
        }
      }
    },
    read: (path) => readText(join(root, path)),
    remove: () => rmSync(root, { recursive: true, force: true }),
  };
}
