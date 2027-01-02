import { readFileSync } from "node:fs";
import { join } from "node:path";

import { checkContractCopies, checkRowSchemaHomes, contractSchemas } from "./contracts.ts";
import { checkFeatureImports } from "./features.ts";
import { listFiles } from "./files.ts";
import { checkRouteTrees } from "./route-trees.ts";
import { checkRuntimes } from "./runtimes.ts";
import { checkTestPlacement } from "./test-placement.ts";
import type { Violation } from "./violation.ts";

/** The code the checks read: the apps' sources and the contracts they must not copy. */
const SOURCE_FILE = /^(?:apps\/[^/]+\/src|packages\/contracts\/src)\/.+\.tsx?$/;
/** A test, which sits beside the code in a `__tests__/` folder (rule 11): it may reach inside a feature and build its own data. */
const TEST_FILE = /(?:^|\/)__tests__\//;
const WORKSPACE_MANIFEST = /^(?:apps|packages)\/[^/]+\/package\.json$/;
/** An app whose routes TanStack Router's generator turns into a route tree. */
const ROUTE_TREE_APP = /^(?<app>apps\/[^/]+)\/(?:tsr\.config\.json|src\/routeTree\.gen\.ts)$/;

/**
 * The checks of rule 60 §20.1 that a lint rule cannot make: those that resolve a path, compare two files, run a
 * generator or read package manifests. The import rules that a pattern can express are in vite.config.ts. With them,
 * rule 11's check that every test sits in a `__tests__/` folder beside its code.
 */
export function checkArchitecture(root: string): Violation[] {
  const files = listFiles(root);
  const sources = files
    .filter((file) => SOURCE_FILE.test(file) && !TEST_FILE.test(file))
    .map((file) => ({ file, text: readFileSync(join(root, file), "utf8") }));
  const schemas = new Map(sources.flatMap(({ file, text }) => [...contractSchemas(file, text)]));
  const workspaces = files
    .filter((file) => WORKSPACE_MANIFEST.test(file))
    .map((file) => ({ file, manifest: JSON.parse(readFileSync(join(root, file), "utf8")) }));
  const routeTreeApps = [...new Set(files.flatMap((file) => ROUTE_TREE_APP.exec(file)?.groups?.["app"] ?? []))];

  return [
    ...sources.flatMap(({ file, text }) => checkFeatureImports(file, text)),
    ...sources.flatMap(({ file, text }) => checkContractCopies(file, text, schemas)),
    ...sources.flatMap(({ file, text }) => checkRowSchemaHomes(file, text)),
    ...checkRouteTrees(root, routeTreeApps),
    ...checkRuntimes(workspaces),
    ...files.flatMap((file) => checkTestPlacement(file)),
  ];
}
