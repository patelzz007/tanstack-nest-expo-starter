import { posix } from "node:path";

import ts from "typescript";

import type { Violation } from "./violation.ts";

/** The source of the apps whose code is split into features. Tests, in `__tests__/` folders, may reach inside one. */
const APP_SOURCE = /^(?<app>apps\/(?:web|admin|mobile))\/src\/(?!(?:.+\/)?__tests__\/).+\.tsx?$/;
/** A path inside a feature: the app, the feature's name, and the path inside it. */
const FEATURE_PATH = /^(?<app>apps\/[^/]+)\/src\/features\/(?<feature>[^/]+)(?:\/(?<inside>.*))?$/;
const PUBLIC_ENTRY = /^index(?:\.[jt]sx?)?$/;

/** Where an import inside an app points, relative to the root, or `undefined` for a package. */
function resolve(app: string, file: string, specifier: string): string | undefined {
  if (specifier.startsWith("@/")) return posix.join(app, "src", specifier.slice(2));
  if (specifier.startsWith("./") || specifier.startsWith("../")) return posix.join(posix.dirname(file), specifier);
  return undefined;
}

/** The feature a path belongs to, and the path inside it. */
function featureOf(path: string): { feature: string; inside: string } | undefined {
  const groups = FEATURE_PATH.exec(path)?.groups;
  if (!groups) return undefined;
  return { feature: `${groups["app"]}/src/features/${groups["feature"]}`, inside: groups["inside"] ?? "" };
}

/**
 * Check 4 of rule 60: code outside a feature (routes, Expo's src/app, the app's components and other features) imports
 * the feature only through its public entry, `features/<name>/index.ts`. Inside a feature every import is free.
 */
export function checkFeatureImports(file: string, source: string): Violation[] {
  const app = APP_SOURCE.exec(file)?.groups?.["app"];
  if (app === undefined) return [];
  const own = featureOf(file)?.feature;

  return ts.preProcessFile(source, true, true).importedFiles.flatMap(({ fileName: specifier }): Violation[] => {
    const target = featureOf(resolve(app, file, specifier) ?? "");
    if (!target || target.feature === own || PUBLIC_ENTRY.test(target.inside) || target.inside === "") return [];
    const name = posix.basename(target.feature);

    return [
      {
        file,
        problem: `imports "${specifier}", a file inside the ${name} feature.`,
        rule: "rule 60 §4.5, check 4 (no cross-feature deep import): code outside a feature uses only its public entry, index.ts.",
        why: `${name} can then reorganise its files without breaking the routes and features that use it, and its index.ts says what it offers.`,
        instead: `import it from "@/features/${name}" or a relative path to the folder (its index.ts), and export it there if it is meant to be used outside the feature.`,
      },
    ];
  });
}
