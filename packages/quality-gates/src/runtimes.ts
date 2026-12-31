import { z } from "zod";

import type { Violation } from "./violation.ts";

/** Where a workspace's code runs. A package that holds only build-time configuration lists none. */
const RuntimeSchema = z.enum(["browser", "node", "react-native"]);

/**
 * An entry of a package that runs on fewer platforms than the rest of it, such as @repo/auth's web forms: its runtimes,
 * and the dependencies that only it imports. The lint keeps the package's other entries off those dependencies, and
 * the apps of the other platforms off the entry.
 */
const EntrySchema = z.object({ runtimes: z.array(RuntimeSchema), dependencies: z.array(z.string()) });

const ManifestSchema = z.object({
  name: z.string(),
  dependencies: z.record(z.string(), z.string()).default({}),
  peerDependencies: z.record(z.string(), z.string()).default({}),
  repo: z.object({ runtimes: z.array(RuntimeSchema), entries: z.record(z.string(), EntrySchema).default({}) }).optional(),
});

const RULE =
  "rule 60 §3.1 and §6.2, check 10 (shared package runtime boundaries): every workspace declares where it runs, and depends only on packages that run there too.";

/** One workspace's package.json, relative to the root, and its parsed text. */
export interface Workspace {
  readonly file: string;
  readonly manifest: object;
}

/**
 * Check 10 of rule 60: every workspace declares the runtimes its code supports in `"repo": { "runtimes": [...] }` of its
 * package.json, and each workspace package it depends on at run time supports every one of them. Development
 * dependencies are tools of the build and the tests, so they are not counted. A dependency that one entry alone imports
 * (`"repo": { "entries": { "./web/*": { "runtimes": [...], "dependencies": [...] } } }`) needs only that entry's runtimes.
 */
export function checkRuntimes(workspaces: Workspace[]): Violation[] {
  const violations: Violation[] = [];
  const declared = new Map<string, z.infer<typeof RuntimeSchema>[]>();
  const parsed = workspaces.map(({ file, manifest }) => ({ file, result: ManifestSchema.safeParse(manifest) }));

  for (const { file, result } of parsed) {
    if (!result.success) {
      violations.push({
        file,
        problem: `"repo.runtimes" is not a list of ${RuntimeSchema.options.join(", ")}: ${result.error.issues.map(({ message }) => message).join("; ")}.`,
        rule: RULE,
        why: "the checker can only keep a package off a platform it names.",
        instead: `write each runtime as one of ${RuntimeSchema.options.map((runtime) => `"${runtime}"`).join(", ")}.`,
      });
    } else if (result.data.repo === undefined) {
      violations.push({
        file,
        problem: `${result.data.name} does not say where its code runs.`,
        rule: RULE,
        why: "a package used by a browser, a server and a phone must support all three; without the list nobody can tell.",
        instead: `add "repo": { "runtimes": [...] } with the runtimes its code supports (${RuntimeSchema.options.join(", ")}), or [] for build-time configuration only.`,
      });
    } else {
      declared.set(result.data.name, result.data.repo.runtimes);
    }
  }

  for (const { file, result } of parsed) {
    if (!result.success) continue;
    const { name, dependencies, peerDependencies, repo } = result.data;
    const entries = Object.values(repo?.entries ?? {});

    for (const dependency of Object.keys({ ...dependencies, ...peerDependencies })) {
      const own = entries.find((entry) => entry.dependencies.includes(dependency))?.runtimes ?? declared.get(name) ?? [];
      const supported = declared.get(dependency);
      const missing = own.filter((runtime) => supported !== undefined && !supported.includes(runtime));
      if (missing.length === 0) continue;

      violations.push({
        file,
        problem: `${name} runs on ${own.join(", ")}, but its dependency ${dependency} does not support ${missing.join(", ")}.`,
        rule: RULE,
        why: `${name}'s code would load ${dependency} where it cannot run, which fails only when that platform's bundle is built or opened.`,
        instead: `depend on a package that supports ${missing.join(", ")}, move the platform's code into its own package, or, if ${dependency} does support it, add it to that package's "repo.runtimes".`,
      });
    }
  }

  return violations;
}
