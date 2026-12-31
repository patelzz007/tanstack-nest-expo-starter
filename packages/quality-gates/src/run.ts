import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import { checkArchitecture } from "./architecture.ts";
import { budgets } from "./bundles.ts";
import { compare, CountsSchema, type Counts } from "./counts.ts";
import { uncovered } from "./coverage.ts";
import { listFiles } from "./files.ts";
import { generateFeature } from "./generate-feature.ts";
import { checkSkills } from "./skills.ts";
import { countViolations } from "./strict.ts";
import { explain } from "./violation.ts";

/**
 * Every report the coverage gate reads: the root Vitest run, then each workspace that only Jest can run. A workspace
 * listed here must be excluded from the Vitest report, and `test:coverage` must produce its report.
 */
const COVERAGE_REPORTS = [
  "coverage/coverage-summary.json",
  "packages/ui-native/coverage/coverage-summary.json",
  "apps/mobile/coverage/coverage-summary.json",
];
const CommandSchema = z.enum(["strict", "coverage", "skills", "architecture", "generate:feature", "budgets"]);
const SOURCE_FILE = /\.[cm]?[jt]sx?$/;
const GENERATED_FILE = /\.d\.ts$|\.gen\.ts$/;
/** Untouched registry copies, kept only as the base for merging upstream updates. */
const VENDORED_UPSTREAM = "packages/ui/upstream/";

/** Scans every hand-maintained source file that git tracks or would add. */
function strictCounts(root: string): Counts {
  const counts: Counts = {};

  for (const file of listFiles(root)) {
    if (!SOURCE_FILE.test(file) || GENERATED_FILE.test(file)) continue;
    if (file.startsWith(VENDORED_UPSTREAM)) continue;

    const found = countViolations(file, readFileSync(join(root, file), "utf8"));
    if (Object.keys(found).length > 0) counts[file] = found;
  }

  return counts;
}

/** Merges the coverage reports. A missing report throws, so that no runner's code goes unmeasured. */
function coverageCounts(root: string): Counts {
  return Object.assign(
    {},
    ...COVERAGE_REPORTS.map((report) => uncovered(JSON.parse(readFileSync(join(root, report), "utf8")), root)),
  );
}

/** Sorts files and rules so that a baseline only changes where its counts change. */
function serialise(counts: Counts): string {
  const sorted = Object.entries(counts)
    .toSorted(([left], [right]) => left.localeCompare(right))
    .map(([file, rules]): [string, Record<string, number>] => [file, Object.fromEntries(Object.entries(rules).toSorted())]);

  return `${JSON.stringify(Object.fromEntries(sorted), null, 2)}\n`;
}

/** Prints what the skill check found, and returns the exit code. */
function skills(root: string, log: (line: string) => void): number {
  const { count, errors } = checkSkills(root);
  if (errors.length > 0) {
    log("Claude skill validation FAILED");
    errors.forEach((error) => log(`- ${error}`));
    return 1;
  }
  log(`Claude skill validation PASSED: ${count} skills checked.`);
  return 0;
}

/** Prints what the architecture checks found, and returns the exit code. */
function architecture(root: string, log: (line: string) => void): number {
  const violations = checkArchitecture(root);
  if (violations.length > 0) {
    violations.forEach((violation) => explain(violation).forEach((line) => log(line)));
    log(
      `architecture: ${violations.length} violation(s) of rules 60 and 11. Each says why the rule exists and what to do instead.`,
    );
    return 1;
  }
  log(
    "architecture: feature entries, contract schemas, route trees and package runtimes keep to rule 60, and every test sits in a __tests__ folder (rule 11).",
  );
  return 0;
}

/**
 * Compares one gate's current counts with its baseline in `quality/`. Returns the exit code.
 * `--update` records improvements and never accepts an increase, except to create the first
 * baseline. A stale strict baseline fails too, so that a fix cannot silently regress later.
 */
export function run(args: string[], root: string, log: (line: string) => void): number {
  const command = CommandSchema.parse(args.at(0));
  if (command === "skills") return skills(root, log);
  if (command === "architecture") return architecture(root, log);
  if (command === "generate:feature") return generateFeature(args.slice(1), root, log);
  if (command === "budgets") return budgets(root, log);
  const update = args.includes("--update");
  const file = join(root, "quality", `${command}-baseline.json`);
  const current = command === "strict" ? strictCounts(root) : coverageCounts(root);
  const exists = existsSync(file);
  const baseline = exists ? CountsSchema.parse(JSON.parse(readFileSync(file, "utf8"))) : {};
  const { increased, decreased } = compare(baseline, current);

  if (increased.length > 0 && (exists || !update)) {
    increased.forEach((line) => log(line));
    log(`${command}: ${increased.length} count(s) got worse. Fix them; the baseline never rises.`);
    return 1;
  }

  if (update) {
    mkdirSync(join(root, "quality"), { recursive: true });
    writeFileSync(file, serialise(current));
    log(`${command}: baseline written.`);
    return 0;
  }

  if (decreased.length > 0) {
    decreased.forEach((line) => log(line));
    log(`${command}: the baseline is stale. Run \`pnpm ${command}:update\` and commit it.`);
    // Strict counts are exact. Coverage can rise by chance when a slow run reaches a timer.
    return command === "strict" ? 1 : 0;
  }

  log(`${command}: no change from the baseline.`);
  return 0;
}
