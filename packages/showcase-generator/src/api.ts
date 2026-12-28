// Reads the kit's API reference from its real TypeScript: the components, hooks and helpers a kit module exports, and
// for each component the props it declares itself (name, type, default, description), with what it inherits summarised
// in one line. A default is the initializer of the destructured prop, a `props.x ?? value` fallback, or the `cva`
// default variant of the component's own file.

import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

import ts from "typescript";

import type { ShowcaseCatalogComponent, ShowcaseLayout } from "./layout.ts";

export type ApiEntryKind = "component" | "hook" | "function";

export interface ApiProp {
  readonly name: string;
  readonly type: string;
  /** The default as source text (`"md"`, `false`), or `null` when there is none. */
  readonly defaultValue: string | null;
  readonly description: string;
  readonly required: boolean;
}

export interface ApiEntry {
  readonly name: string;
  readonly kind: ApiEntryKind;
  readonly module: string;
  readonly description: string;
  readonly props: readonly ApiProp[];
  /** What else a component accepts, e.g. `React Native props`. */
  readonly inherits: readonly string[];
  /** A hook's or helper's call signature; `null` for components. */
  readonly signature: string | null;
}

export interface ComponentApi {
  readonly slug: string;
  readonly entries: readonly ApiEntry[];
}

/** A type longer than this is cut, with an ellipsis. */
const MAX_TYPE_LENGTH = 240;
const COMPONENT_NAME = /^[A-Z][A-Za-z0-9]*$/u;
const HOOK_NAME = /^use[A-Z][A-Za-z0-9]*$/u;
const FUNCTION_NAME = /^[a-z][A-Za-z0-9]*$/u;
const DEFAULT_VARIANTS = /defaultVariants:\s*\{(?<body>[^}]*)\}/gu;
const DEFAULT_VARIANT_ENTRY = /(?<key>[A-Za-z0-9_]+):\s*(?<value>"[^"]*"|true|false|\d+)/gu;
const PROPS_FALLBACK = /\bprops\.(?<key>[A-Za-z0-9_]+)\s*\?\?\s*(?<value>"[^"]*"|-?\d[\d_.]*|true|false)(?=\s*[,;)\]}])/gu;
const COMPONENTS_FOLDER = "components";

/** A catalog module's path inside the kit: a bare name is a component, a path is itself (`lib/use-file-upload`). */
export function kitPathOf(module: string): string {
  return module.includes("/") ? module : `${COMPONENTS_FOLDER}/${module}`;
}

/** The kit file of a catalog module, or `null` when there is none. */
export function fileOfModule(layout: ShowcaseLayout, module: string): string | null {
  const base = path.join(layout.appRoot, layout.kitDir, kitPathOf(module));
  return [`${base}.tsx`, `${base}.ts`].find((candidate: string): boolean => existsSync(candidate)) ?? null;
}

/** What the catalog misses, sorted: a kit component in no entry and not left out, and a named module with no file. */
export function catalogGaps(
  layout: ShowcaseLayout,
  catalog: readonly ShowcaseCatalogComponent[],
  notShown: readonly string[],
): string[] {
  const named = catalog.flatMap((component): readonly string[] => component.modules);
  const covered = new Set([...named, ...notShown]);
  const unshown = readdirSync(path.join(layout.appRoot, layout.kitDir, COMPONENTS_FOLDER))
    .filter((file: string): boolean => file.endsWith(".tsx"))
    .map((file: string): string => file.slice(0, -".tsx".length))
    .filter((module: string): boolean => !covered.has(module))
    .map((module: string): string => `kit component "${module}" is in no catalog entry`);
  const missing = named
    .filter((module: string): boolean => fileOfModule(layout, module) === null)
    .map((module: string): string => `catalog module "${module}" has no kit file`);
  return [...unshown, ...missing].toSorted();
}

/** `text` on one line, cut to the longest length shown. */
export function clipType(text: string): string {
  const flat = text.replace(/\s+/gu, " ");
  return flat.length <= MAX_TYPE_LENGTH ? flat : `${flat.slice(0, MAX_TYPE_LENGTH - 1)}…`;
}

/** The `cva` default variants and `props.x ?? value` fallbacks a file writes, by prop name. */
export function textDefaultsOf(source: string): ReadonlyMap<string, string> {
  const variants = [...source.matchAll(DEFAULT_VARIANTS)].flatMap((block): [string, string][] =>
    [...String(block.groups?.["body"]).matchAll(DEFAULT_VARIANT_ENTRY)].map((entry): [string, string] => [
      String(entry.groups?.["key"]),
      String(entry.groups?.["value"]),
    ]),
  );
  const fallbacks = [...source.matchAll(PROPS_FALLBACK)].map((match): [string, string] => [
    String(match.groups?.["key"]),
    String(match.groups?.["value"]),
  ]);
  return new Map([...variants, ...fallbacks]);
}

/** Whether a default's source text can be a value of the prop's type (a `cva` variant may share a prop's name). */
export function defaultFitsType(typeText: string, value: string): boolean {
  const words = new Set(typeText.split(/[^\w"$.-]+/u));
  if ([...words].some((word: string): boolean => /^[A-Z]/u.test(word))) return true;
  if (value === "true" || value === "false") return words.has("boolean") || words.has(value);
  if (value === "null") return words.has("null");
  if (value.startsWith('"')) return words.has("string") || typeText.includes(value);
  return /^-?\d/u.test(value) ? words.has("number") || words.has(value) : true;
}

function kindOf(name: string): ApiEntryKind | null {
  // `cva()` constants and React contexts are documented through the component that uses them.
  if (name.endsWith("Variants") || name.endsWith("Context")) return null;
  if (HOOK_NAME.test(name)) return "hook";
  if (COMPONENT_NAME.test(name)) return "component";
  return FUNCTION_NAME.test(name) ? "function" : null;
}

const BASE_UI_PART = /\/@base-ui\/react\/(?:esm\/|cjs\/)?(?<part>[a-z-]+)\//u;
/** Base UI's shared plumbing: its props are the element's, not a part's. */
const BASE_UI_PLUMBING: ReadonlySet<string> = new Set(["internals", "utils", "use-render", "merge-props", "types"]);

/** Where a prop of a React Native kit comes from. */
export function nativeInheritedFrom(declarationPath: string): string | null {
  if (declarationPath.includes("/react-native/")) return "React Native props";
  return declarationPath.includes("/@types/react/") ? "React props" : null;
}

/** Where a prop of a Base UI web kit comes from. */
export function webInheritedFrom(declarationPath: string): string | null {
  const part = BASE_UI_PART.exec(declarationPath)?.groups?.["part"];
  if (part !== undefined) return BASE_UI_PLUMBING.has(part) ? "HTML attributes" : `Base UI ${part} props`;
  return declarationPath.includes("/@types/react/") ? "HTML attributes" : null;
}

/** The first `{ a = 1, b }` parameter pattern under `node`: where a component destructures its props. */
function propsPatternOf(node: ts.Node): ts.ObjectBindingPattern | undefined {
  return ts.forEachChild(node, (child: ts.Node): ts.ObjectBindingPattern | undefined =>
    ts.isObjectBindingPattern(child) ? child : propsPatternOf(child),
  );
}

function patternDefaultsOf(declaration: ts.Node): ReadonlyMap<string, string> {
  const elements = propsPatternOf(declaration)?.elements ?? [];
  return new Map(
    [...elements].flatMap((element): [string, string][] =>
      element.initializer === undefined
        ? []
        : [[(element.propertyName ?? element.name).getText(), element.initializer.getText()]],
    ),
  );
}

interface Reader {
  readonly inheritedFrom: ShowcaseLayout["inheritedFrom"];
  readonly checker: ts.TypeChecker;
  readonly program: ts.Program;
}

function descriptionOf(reader: Reader, symbol: ts.Symbol): string {
  return ts.displayPartsToString(symbol.getDocumentationComment(reader.checker)).replace(/\s+/gu, " ").trim();
}

function propOf(
  reader: Reader,
  prop: ts.Symbol,
  location: ts.Node,
  defaults: ReadonlyMap<string, string>,
  inherits: Set<string>,
): ApiProp[] {
  const declarationPath = String(prop.declarations?.at(0)?.getSourceFile().fileName);
  if (declarationPath.includes("/node_modules/") && !declarationPath.includes("/class-variance-authority/")) {
    const from = reader.inheritedFrom(declarationPath);
    if (from !== null) inherits.add(from);
    return [];
  }
  const typeText = reader.checker.typeToString(reader.checker.getTypeOfSymbolAtLocation(prop, location));
  const found = defaults.get(prop.name);
  return [
    {
      name: prop.name,
      type: clipType(typeText.replace(/ \| undefined$/u, "")),
      defaultValue: found !== undefined && defaultFitsType(typeText, found) ? found : null,
      description: descriptionOf(reader, prop),
      required: (prop.flags & ts.SymbolFlags.Optional) === 0,
    },
  ];
}

/** One export as a reference row, or none for what is not documented (types, constants). */
function entryOf(reader: Reader, exported: ts.Symbol, moduleSpecifier: string): ApiEntry[] {
  const kind = kindOf(exported.name);
  const symbol = (exported.flags & ts.SymbolFlags.Alias) === 0 ? exported : reader.checker.getAliasedSymbol(exported);
  const declaration = symbol.valueDeclaration;
  if (kind === null || declaration === undefined) return [];
  if (ts.isVariableDeclaration(declaration) && declaration.getText().includes("= cva(")) return [];
  const type = reader.checker.getTypeOfSymbolAtLocation(symbol, declaration);
  const signature = type.getCallSignatures().at(0);
  if (signature === undefined) return [];
  const shared = { name: exported.name, kind, module: moduleSpecifier, description: descriptionOf(reader, symbol) };
  if (kind !== "component") {
    return [{ ...shared, props: [], inherits: [], signature: clipType(reader.checker.typeToString(type)) }];
  }
  const defaults = new Map([...textDefaultsOf(declaration.getSourceFile().text), ...patternDefaultsOf(declaration)]);
  const inherits = new Set<string>();
  const parameter = signature.getParameters().at(0);
  const props =
    parameter === undefined
      ? []
      : reader.checker
          .getTypeOfSymbolAtLocation(parameter, declaration)
          .getProperties()
          .flatMap((prop): ApiProp[] => propOf(reader, prop, declaration, defaults, inherits));
  return [{ ...shared, props, inherits: [...inherits].toSorted(), signature: null }];
}

const KIND_ORDER: Readonly<Record<ApiEntryKind, number>> = { component: 0, hook: 1, function: 2 };

/** Reading order: the page's own component, other components, hooks, helpers; each name once. */
export function orderEntries(primary: string, entries: readonly ApiEntry[]): ApiEntry[] {
  const rank = (entry: ApiEntry): number => (entry.name === primary ? -1 : KIND_ORDER[entry.kind]);
  const unique = new Map(entries.map((entry: ApiEntry): [string, ApiEntry] => [entry.name, entry]));
  return [...unique.values()].toSorted((left, right): number => rank(left) - rank(right));
}

function programOf(tsconfig: string): ts.Program {
  const config = ts.readConfigFile(tsconfig, (file: string): string | undefined => ts.sys.readFile(file));
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, path.dirname(tsconfig));
  return ts.createProgram(parsed.fileNames, parsed.options);
}

/** Every catalog component's API, from the type checker. */
export function extractComponentApis(layout: ShowcaseLayout, catalog: readonly ShowcaseCatalogComponent[]): ComponentApi[] {
  const program = programOf(path.join(layout.appRoot, layout.tsconfig));
  const reader: Reader = { program, checker: program.getTypeChecker(), inheritedFrom: layout.inheritedFrom };
  return catalog.map((component): ComponentApi => {
    const entries = component.modules.flatMap((module: string): ApiEntry[] => {
      const file = fileOfModule(layout, module);
      const source = file === null ? undefined : reader.program.getSourceFile(file);
      const moduleSymbol = source === undefined ? undefined : reader.checker.getSymbolAtLocation(source);
      if (moduleSymbol === undefined) {
        throw new Error(`showcase generator: the kit module "${module}" is not part of ${layout.tsconfig}'s program`);
      }
      return reader.checker
        .getExportsOfModule(moduleSymbol)
        .flatMap((exported): ApiEntry[] => entryOf(reader, exported, `${layout.kitAlias}${kitPathOf(module)}`));
    });
    return { slug: component.slug, entries: orderEntries(component.name, entries) };
  });
}
