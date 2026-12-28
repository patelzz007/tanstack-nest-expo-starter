// The features and Do / Don't pairs of each component, read from its folder (`<examples>/<slug>/`): features.json (one
// entry per feature, in order) and guidelines.json (the pairs, each side with its text and a live example).

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { z } from "zod";

import type { ShowcaseLayout } from "./layout.ts";
import { uniqueAnchors } from "./naming.ts";

export const FEATURE_MANIFEST = "features.json";
export const GUIDELINES_MANIFEST = "guidelines.json";
/** Every component shows at least this many Do / Don't pairs. */
export const MIN_GUIDELINES = 2;

const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const PASCAL_EXPORT = /^[A-Z][A-Za-z0-9]*$/u;

const ReferenceSchema = z.object({ file: z.string().regex(KEBAB), export: z.string().regex(PASCAL_EXPORT) });
const FeatureManifestSchema = z
  .array(
    ReferenceSchema.extend({
      id: z.string().regex(/^c-[a-z0-9-]+$/u),
      label: z.string().trim().min(1).max(80),
      description: z.string().trim().min(1).max(320),
      /**
       * The page part the feature sits on ("Finding rows"). A component with many heavy examples splits its page into
       * parts, one route each (`/components/<slug>/<part>`), so a page never runs every example at once.
       */
      group: z.string().trim().min(1).max(80).optional(),
    }),
  )
  .min(1)
  .refine(
    (entries): boolean =>
      entries.every((entry): boolean => entry.group !== undefined) ||
      entries.every((entry): boolean => entry.group === undefined),
    { error: "either every feature names its group or none does" },
  );
/** The route segment a page part may not take: the component's docs page lives there. */
const RESERVED_PART = "docs";
const SideSchema = ReferenceSchema.extend({ text: z.string().trim().min(1).max(320) });
const GuidelinesManifestSchema = z
  .array(z.strictObject({ title: z.string().trim().min(1).max(80), do: SideSchema, dont: SideSchema }))
  .min(MIN_GUIDELINES);

export interface ExampleFile {
  readonly file: string;
  readonly export: string;
  readonly source: string;
}

export interface GeneratedFeature extends ExampleFile {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly anchor: string;
  /** The id of the page part the feature sits on, or `null` when the component's page is not split. */
  readonly part: string | null;
}

/** One part of a split component page: its route segment and its title. */
export interface GeneratedPart {
  readonly id: string;
  readonly label: string;
}

export interface GuidelineSide extends ExampleFile {
  readonly text: string;
}

export interface Guideline {
  readonly title: string;
  readonly do: GuidelineSide;
  readonly dont: GuidelineSide;
}

export interface ComponentFeatures {
  readonly slug: string;
  readonly features: readonly GeneratedFeature[];
  /** The page's parts, in order of first use; empty for a component on one page. */
  readonly parts: readonly GeneratedPart[];
  readonly guidelines: readonly Guideline[];
}

function parsed<T>(schema: z.ZodType<T>, file: string): T {
  const result = schema.safeParse(JSON.parse(readFileSync(file, "utf8")));
  if (!result.success) throw new Error(`${file}: ${result.error.message}`);
  return result.data;
}

/** The component folders (one per slug), sorted. */
export function componentSlugs(layout: ShowcaseLayout): string[] {
  return readdirSync(path.join(layout.appRoot, layout.examplesDir), { withFileTypes: true })
    .filter((entry): boolean => entry.isDirectory())
    .map((entry): string => entry.name)
    .toSorted();
}

/** One component's features and guidelines. */
export function readComponent(layout: ShowcaseLayout, slug: string): ComponentFeatures {
  const folder = path.join(layout.appRoot, layout.examplesDir, slug);
  const exampleOf = (reference: z.output<typeof ReferenceSchema>): ExampleFile => {
    const file = path.join(folder, `${reference.file}.tsx`);
    if (!existsSync(file)) throw new Error(`${folder}: names ${reference.file}.tsx, which does not exist`);
    return { file: reference.file, export: reference.export, source: readFileSync(file, "utf8") };
  };
  const manifest = parsed(FeatureManifestSchema, path.join(folder, FEATURE_MANIFEST));
  const anchors = uniqueAnchors(
    manifest.map((entry): string => entry.label),
    layout.anchorOf,
  );
  const parts = new Map<string, GeneratedPart>();
  const partOf = (group: string): string => {
    const id = layout.anchorOf(group);
    if (id === RESERVED_PART) throw new Error(`${folder}: group "${group}" would take the docs page's route`);
    parts.set(id, { id, label: group });
    return id;
  };
  const features = manifest.map((entry, position): GeneratedFeature => ({
    ...exampleOf(entry),
    id: entry.id,
    label: entry.label,
    description: entry.description,
    anchor: String(anchors.at(position)),
    part: entry.group === undefined ? null : partOf(entry.group),
  }));
  const guidelinesFile = path.join(folder, GUIDELINES_MANIFEST);
  const sideOf = (side: z.output<typeof SideSchema>): GuidelineSide => ({ ...exampleOf(side), text: side.text });
  const guidelines = existsSync(guidelinesFile)
    ? parsed(GuidelinesManifestSchema, guidelinesFile).map((guideline): Guideline => ({
        title: guideline.title,
        do: sideOf(guideline.do),
        dont: sideOf(guideline.dont),
      }))
    : [];
  return { slug, features, parts: [...parts.values()], guidelines };
}

/** Every example file a component's module imports (each file once). */
export function examplesOf({ features, guidelines }: ComponentFeatures): ExampleFile[] {
  const all = [...features, ...guidelines.flatMap((guideline): GuidelineSide[] => [guideline.do, guideline.dont])];
  return [...new Map(all.map((example): [string, ExampleFile] => [example.file, example])).values()];
}
