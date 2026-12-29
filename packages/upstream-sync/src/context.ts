import { readFileSync } from "node:fs";
import { join } from "node:path";

import { readText } from "./files.ts";
import { ComponentsSchema, ManifestSchema, type Components, type Manifest } from "./schemas.ts";

/** A program and the arguments that always precede the caller's own. */
export type Command = [program: string, ...args: string[]];

/** The network and the clock, injected so that tests need neither. */
export interface Http {
  fetch: (url: string) => Promise<Response>;
  sleep: (milliseconds: number) => Promise<void>;
}

/** Everything the tool touches outside its own process. */
export interface Context {
  /** Repository root. */
  root: string;
  http: Http;
  shadcn: Command;
  formatter: Command;
  log: (line: string) => void;
}

export interface Folders {
  ui: string;
  src: string;
  upstream: string;
  manifest: string;
}

/** The folders of the UI package. */
export function folders(context: Context): Folders {
  const ui = join(context.root, "packages/ui");
  const upstream = join(ui, "upstream");
  return { ui, src: join(ui, "src"), upstream, manifest: join(upstream, "manifest.json") };
}

/** Reads the shadcn configuration of the UI package. */
export function readComponents(context: Context): Components {
  const file = join(folders(context).ui, "components.json");
  return ComponentsSchema.parse(JSON.parse(readFileSync(file, "utf8")));
}

/** Reads the manifest. Before the first snapshot it is empty. */
export function readManifest(context: Context): Manifest {
  return ManifestSchema.parse(JSON.parse(readText(folders(context).manifest) ?? "{}"));
}

/** The manifest as stored: sorted, so that a diff shows only real changes. */
export function serialiseManifest(manifest: Manifest): string {
  const sorted = Object.entries(manifest).toSorted(([left], [right]) => left.localeCompare(right));
  return `${JSON.stringify(Object.fromEntries(sorted), null, 2)}\n`;
}

/** The context for a real run from a checkout of this repository. */
export function createContext(root: string): Context {
  return {
    root,
    http: {
      fetch: (url) => fetch(url),
      sleep: (milliseconds) =>
        new Promise<void>((resolve) => {
          setTimeout(resolve, milliseconds);
        }),
    },
    shadcn: [process.execPath, join(root, "packages/ui/node_modules/shadcn/dist/index.js")],
    formatter: [process.execPath, join(root, "node_modules/vite-plus/bin/vp"), "fmt"],
    log: (line) => console.log(line),
  };
}
