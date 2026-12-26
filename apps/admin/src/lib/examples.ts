import { lazy, type ComponentType } from 'react';
import { z } from 'zod';

/** Every export of an example file is a function: the demo itself, or a helper beside it. */
type ExampleModule = Record<string, object>;

export type Example = { name: string; Component: ComponentType };

const functionSchema = z.instanceof(Function);
const componentSchema = z.custom<ComponentType>((value) => functionSchema.safeParse(value).success);

const fileNameSchema = z.object({ name: z.string(), family: z.string(), order: z.coerce.number() });

/** Stands in for a file that exports no component, so that its card renders empty. */
const NoComponent = (): null => null;

/**
 * Finds the demo component of an example module. Most files export `Pattern`; a few (charts) use
 * another component name, which the capital initial tells apart from helper functions.
 */
export const pickComponent = (module: ExampleModule): ComponentType => {
  const candidates = [
    module['Pattern'],
    ...Object.entries(module)
      .filter(([name]) => /^[A-Z]/.test(name))
      .map(([, value]) => value),
  ];

  for (const candidate of candidates) {
    const parsed = componentSchema.safeParse(candidate);
    if (parsed.success) return parsed.data;
  }

  return NoComponent;
};

type NumberedExample = Example & { order: number };

/**
 * Groups example files by the family in their name (`c-<family>-<number>.tsx`), each family in
 * number order. A file named any other way is not an example and is left out.
 */
export const groupFamilies = (
  loaders: Record<string, () => Promise<ExampleModule>>,
): ReadonlyMap<string, Example[]> => {
  const families = new Map<string, NumberedExample[]>();

  for (const [path, load] of Object.entries(loaders)) {
    const match = /(?<name>c-(?<family>.+)-(?<order>\d+))\.tsx$/.exec(path);
    const parsed = fileNameSchema.safeParse(match?.groups);
    if (!parsed.success) continue;

    const { name, family, order } = parsed.data;
    const Component = lazy(async () => ({ default: pickComponent(await load()) }));
    const list = families.get(family) ?? [];

    list.push({ name, order, Component });
    families.set(family, list);
  }

  for (const list of families.values()) list.sort((a, b) => a.order - b.order);

  return families;
};

const families = groupFamilies(
  import.meta.glob<ExampleModule>('../../../../packages/ui/src/components/examples/c-*.tsx'),
);

export const familyNames = [...families.keys()].toSorted();

/** The examples of one family in file-number order; empty for a family that does not exist. */
export const getExamples = (family: string): Example[] => families.get(family) ?? [];
