import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { z } from "zod";

const USAGE = "Usage: pnpm generate:feature <name> --app web|admin|mobile [--dry-run]";

const OptionsSchema = z.object({
  name: z.string().regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/, "the name is the feature's folder: kebab-case, such as help-center"),
  app: z.enum(["web", "admin", "mobile"]),
  dryRun: z.boolean(),
});

type Options = z.infer<typeof OptionsSchema>;

/** The options, and whatever else was on the command line, which must be nothing. */
const ArgumentsSchema = OptionsSchema.extend({ extra: z.array(z.string()).max(0, "unexpected arguments") });

/** One file the generator writes, relative to the root. */
interface GeneratedFile {
  readonly path: string;
  readonly text: string;
}

/** Reads the command line: a name, `--app <app>` and an optional `--dry-run`. */
function parseOptions(args: string[]): z.ZodSafeParseResult<z.infer<typeof ArgumentsSchema>> {
  const rest = [...args];
  const extra: string[] = [];
  const options = { name: "", app: "", dryRun: false, extra };

  for (let arg = rest.shift(); arg !== undefined; arg = rest.shift()) {
    if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--app") options.app = rest.shift() ?? "";
    else if (arg.startsWith("-") || options.name !== "") extra.push(arg);
    else options.name = arg;
  }

  return ArgumentsSchema.safeParse(options);
}

/** `help-center` as `HelpCenter`, the name of its component. */
function pascalCase(name: string): string {
  return name
    .split("-")
    .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
    .join("");
}

/** `help-center` as `Help center`, the screen's heading. */
function title(name: string): string {
  const words = name.replaceAll("-", " ");
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}

/** The screen of a web app's feature: a heading, which a route renders inside its page. */
function webScreen(component: string, heading: string): string {
  return `import type { ReactElement } from "react";

/** The ${heading.toLowerCase()} screen. A route renders it; components/, hooks/ and api/ grow beside it when there is code for them. */
export function ${component}(): ReactElement {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">${heading}</h1>
    </div>
  );
}
`;
}

/** The screen of the phone app's feature: a heading in the app's screen frame. */
function mobileScreen(component: string, heading: string): string {
  return `import { Heading } from "@repo/ui-native/components/text";
import type { ReactElement } from "react";

import { Screen } from "../../components/layouts/screen";

/** The ${heading.toLowerCase()} screen. A route in src/app renders it; components/, hooks/ and api/ grow beside it when there is code for them. */
export function ${component}(): ReactElement {
  return (
    <Screen>
      <Heading>${heading}</Heading>
    </Screen>
  );
}
`;
}

/** The feature's public entry: the only file that code outside the feature imports. */
function publicEntry(name: string, component: string): string {
  return `// The public entry of the ${name} feature (rule 60 §4.5). Code outside the feature imports only what this file exports.
export { ${component} } from "./${name}-screen";
`;
}

/** A test of a web app's screen, run by Vitest. */
function webTest(name: string, component: string, heading: string): string {
  return `import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { ${component} } from "../../src/features/${name}";

afterEach(cleanup);

describe("${component}", () => {
  it("names the screen in its heading", () => {
    render(<${component} />);

    expect(screen.getByRole("heading", { level: 1, name: "${heading}" })).toBeDefined();
  });
});
`;
}

/** A test of the phone app's screen, run by Jest. */
function mobileTest(name: string, component: string, heading: string): string {
  return `import { render, screen } from "@testing-library/react-native";

import { ${component} } from "../../src/features/${name}";

describe("${component}", () => {
  it("names the screen in its heading", async () => {
    await render(<${component} />);

    expect(screen.getByRole("header", { name: "${heading}" })).toBeOnTheScreen();
  });
});
`;
}

/**
 * The files of a new feature, as rule 60 §15.2 asks: a screen, the public entry and a test, and no empty folder. The
 * feature's components/, hooks/, api/, models/ and utils/ are made when there is code for them.
 */
export function featureFiles({ name, app }: Options): GeneratedFile[] {
  const component = `${pascalCase(name)}Screen`;
  const heading = title(name);
  const feature = `apps/${app}/src/features/${name}`;
  const mobile = app === "mobile";

  return [
    { path: `${feature}/${name}-screen.tsx`, text: mobile ? mobileScreen(component, heading) : webScreen(component, heading) },
    { path: `${feature}/index.ts`, text: publicEntry(name, component) },
    {
      path: `apps/${app}/test/${name}/${name}-screen.test.tsx`,
      text: mobile ? mobileTest(name, component, heading) : webTest(name, component, heading),
    },
  ];
}

/**
 * `pnpm generate:feature <name> --app web|admin|mobile [--dry-run]`: writes a new feature's files, or with `--dry-run`
 * prints them. It never overwrites: if any of the files exists it writes none. Returns the exit code.
 */
export function generateFeature(args: string[], root: string, log: (line: string) => void): number {
  const parsed = parseOptions(args);
  if (!parsed.success) {
    parsed.error.issues.forEach(({ path, message }) => log(`${path.join(".")}: ${message}`));
    log(USAGE);
    return 1;
  }
  const options = parsed.data;
  const files = featureFiles(options);
  const existing = files.filter(({ path }) => existsSync(join(root, path)));

  if (existing.length > 0) {
    existing.forEach(({ path }) => log(`${path} already exists.`));
    log("generate:feature never overwrites a file, so it wrote nothing. Choose another name, or move the files away first.");
    return 1;
  }

  for (const { path, text } of files) {
    if (options.dryRun) {
      log(`Would create ${path}:`);
      log(text);
      continue;
    }
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text, { flag: "wx" });
    log(`Created ${path}`);
  }

  const routes = options.app === "mobile" ? "apps/mobile/src/app" : `apps/${options.app}/src/routes`;
  const component = `${pascalCase(options.name)}Screen`;
  log(
    `${options.dryRun ? "Nothing was written. " : ""}Next: add a route in ${routes} that renders <${component} /> from "@/features/${options.name}", then review the generated code.`,
  );
  return 0;
}
