import { lazy, type ComponentType } from 'react';

type ExampleModule = Record<string, unknown>;

const modules = import.meta.glob<ExampleModule>(
  '../../../../packages/ui/src/components/examples/c-*.tsx',
);

export type Example = { name: string; Component: ComponentType };

// Most files export `Pattern`; a few (charts) use another component name.
const pickComponent = (module: ExampleModule): ComponentType => {
  const found =
    module['Pattern'] ??
    Object.entries(module).find(
      ([name, value]) => /^[A-Z]/.test(name) && typeof value === 'function',
    )?.[1];

  return (found ?? (() => null)) as ComponentType;
};

const families = new Map<string, Array<Example & { order: number }>>();

for (const [path, load] of Object.entries(modules)) {
  const match = /(c-(.+)-(\d+))\.tsx$/.exec(path);
  if (!match) continue;

  const [, name = '', family = '', order = '0'] = match;
  const Component = lazy(async () => ({ default: pickComponent(await load()) }));
  const list = families.get(family) ?? [];

  list.push({ name, order: Number(order), Component });
  families.set(family, list);
}

for (const list of families.values()) list.sort((a, b) => a.order - b.order);

export const familyNames = [...families.keys()].toSorted();

export const getExamples = (family: string): Example[] => families.get(family) ?? [];
