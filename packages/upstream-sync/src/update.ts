import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  folders,
  readComponents,
  readManifest,
  serialiseManifest,
  type Context,
} from './context.ts';
import { readFiles, readText, writeFiles, writeText } from './files.ts';
import { vendoredPath } from './layout.ts';
import { fetchItems } from './registry.ts';
import { RegistryNameSchema } from './schemas.ts';
import { formatFiles, mergeFile, transformItems } from './tools.ts';

const CONFLICT_MARKER = /^<{7} /m;

export interface UpdateReport {
  /** Unedited files that now hold the new upstream version. */
  updated: string[];
  /** Edited files where the upstream change applied cleanly. */
  merged: string[];
  /** Files left with conflict markers to resolve. */
  conflicted: string[];
  /** New files of an item that is already vendored. */
  added: string[];
  /** Skipped, because an earlier conflict is still unresolved. */
  unresolved: string[];
  /** Upstream changed a file that was deleted here. */
  deleted: string[];
  /** The registry no longer provides the file. */
  gone: string[];
}

/**
 * Brings every vendored file up to date with its registry, merging upstream changes into our
 * edits. Everything is downloaded and merged before the first write, so a failed download leaves
 * the checkout as it was.
 */
export async function update(context: Context): Promise<UpdateReport> {
  const { src, upstream, manifest: manifestPath } = folders(context);
  const components = readComponents(context);
  const manifest = readManifest(context);
  const entries = Object.entries(manifest);
  const report: UpdateReport = {
    updated: [],
    merged: [],
    conflicted: [],
    added: [],
    unresolved: [],
    deleted: [],
    gone: [],
  };
  const sources = new Map<string, string>();
  const bases = new Map<string, string>();

  for (const registry of RegistryNameSchema.options) {
    const tracked = entries.filter(([, source]) => source.registry === registry);
    const names = [...new Set(tracked.map(([, source]) => source.item))];
    const items = await fetchItems(context.http, components, registry, names);
    const theirs = formatFiles(context, transformItems(context, items));
    const changed = new Map<string, string>();

    for (const [path] of tracked) {
      const next = theirs.get(path);
      if (next === undefined) report.gone.push(path);
      else if (next !== readText(join(upstream, path))) changed.set(path, next);
    }

    const current = readFiles(src, [...changed.keys()]);
    const clean = [...current].filter(([, code]) => !CONFLICT_MARKER.test(code));
    const ours = formatFiles(context, new Map(clean));

    for (const [path, next] of changed) {
      const local = ours.get(path);
      if (!current.has(path)) {
        report.deleted.push(path);
      } else if (local === undefined) {
        report.unresolved.push(path);
        continue;
      } else {
        // A manifest entry always has its stored copy, so a missing one is an error.
        const base = readFileSync(join(upstream, path), 'utf8');
        if (local === base) {
          sources.set(path, next);
          report.updated.push(path);
        } else {
          const merge = mergeFile(context, local, base, next);
          sources.set(path, merge.content);
          (merge.conflicted ? report.conflicted : report.merged).push(path);
        }
      }
      bases.set(path, next);
    }

    for (const item of items) {
      for (const file of item.files) {
        const path = vendoredPath(file) ?? '';
        const content = theirs.get(path);
        // Only files that are new to this checkout: never replace one that we have.
        if (content === undefined || manifest[path] || existsSync(join(src, path))) continue;
        manifest[path] = { registry, item: item.name };
        sources.set(path, content);
        bases.set(path, content);
        report.added.push(path);
      }
    }
  }

  writeFiles(src, sources);
  writeFiles(upstream, bases);
  writeText(manifestPath, serialiseManifest(manifest));

  return report;
}
