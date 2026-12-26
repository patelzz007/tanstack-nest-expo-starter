import { TooltipProvider } from "@repo/ui/components/tooltip";
import { render, type RenderResult } from "@testing-library/react";
import { createElement, type ComponentType } from "react";

const modules = import.meta.glob<{ Pattern: ComponentType }>("../src/components/examples/c-*.tsx");

/** Renders one example by its file name, inside the providers the gallery gives it. */
export async function renderExample(name: string): Promise<RenderResult> {
  const load = modules[`../src/components/examples/${name}.tsx`];
  if (!load) throw new Error(`No example called ${name}`);
  const { Pattern } = await load();

  return render(<TooltipProvider>{createElement(Pattern)}</TooltipProvider>);
}

/** The element at `index`, failing the test with a clear message when there is none. */
export function nth<Item>(items: readonly Item[], index: number): Item {
  const item = items.at(index);
  if (item === undefined) throw new Error(`Nothing at index ${index}`);

  return item;
}
