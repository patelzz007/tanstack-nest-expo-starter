import { join } from 'node:path';

import {
  folders,
  readComponents,
  readManifest,
  serialiseManifest,
  type Context,
} from './context.ts';
import { readFiles, writeText } from './files.ts';
import { vendoredPath } from './layout.ts';
import { fetchIndex, fetchItems } from './registry.ts';
import { RegistryNameSchema, type Source } from './schemas.ts';
import { formatFiles, transformItems } from './tools.ts';

export interface RecordReport {
  /** Identical to upstream once both are formatted. */
  exact: string[];
  /** Mapped to an item, but edited here or changed upstream since it was installed. */
  differing: string[];
  /** No registry offers the file. */
  unmapped: string[];
}

interface Match {
  content: string;
  source: Source;
  exact: boolean;
}

/** Which items of which registry claim to provide each path, in order of preference. */
async function findCandidates(context: Context): Promise<Map<string, Source[]>> {
  const components = readComponents(context);
  const candidates = new Map<string, Source[]>();

  for (const registry of RegistryNameSchema.options) {
    for (const item of await fetchIndex(context.http, components, registry)) {
      for (const file of item.files) {
        const path = vendoredPath(file);
        if (!path) continue;
        candidates.set(path, [...(candidates.get(path) ?? []), { registry, item: item.name }]);
      }
    }
  }

  return candidates;
}

/**
 * Stores the registry copy of each named file under `upstream/` and notes its item in the
 * manifest. It is the base that a later update merges from. Files under `src` are only read.
 */
export async function record(context: Context, paths: string[]): Promise<RecordReport> {
  const { src, upstream, manifest: manifestPath } = folders(context);
  const components = readComponents(context);
  const candidates = await findCandidates(context);
  const wanted = new Map(
    paths.flatMap((path): [string, Source[]][] => {
      const sources = candidates.get(path);
      return sources ? [[path, sources]] : [];
    }),
  );
  const ours = formatFiles(context, readFiles(src, [...wanted.keys()]));
  const chosen = new Map<string, Match>();

  for (const registry of RegistryNameSchema.options) {
    const names = [...wanted.values()]
      .flat()
      .filter((source) => source.registry === registry)
      .map((source) => source.item);
    const items = await fetchItems(context.http, components, registry, [...new Set(names)]);
    const theirs = formatFiles(context, transformItems(context, items));

    for (const [path, content] of theirs) {
      const source = wanted.get(path)?.find((candidate) => candidate.registry === registry);
      if (!source) continue;
      const exact = content === ours.get(path);
      const previous = chosen.get(path);
      // The first registry wins, unless only a later one matches the file exactly.
      if (!previous || (exact && !previous.exact)) chosen.set(path, { content, source, exact });
    }
  }

  const manifest = readManifest(context);
  const report: RecordReport = { exact: [], differing: [], unmapped: [] };
  for (const path of paths) {
    const match = chosen.get(path);
    if (!match) {
      report.unmapped.push(path);
      continue;
    }
    const { content, source, exact } = match;
    writeText(join(upstream, path), content);
    manifest[path] = source;
    (exact ? report.exact : report.differing).push(path);
  }
  writeText(manifestPath, serialiseManifest(manifest));

  return report;
}
