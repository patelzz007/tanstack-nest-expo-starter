import { TooltipProvider } from "@repo/ui/components/tooltip";
import { render, type RenderResult } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import type { ComponentType } from "react";

const modules = import.meta.glob<{ Pattern: ComponentType }>("../src/components/examples/c-*.tsx", {
  eager: true,
});

export function example(name: string): ComponentType {
  const module = modules[`../src/components/examples/${name}.tsx`];
  if (!module) throw new Error(`no example ${name}`);
  return module.Pattern;
}

export function setup(name: string): RenderResult & { user: UserEvent } {
  const Example = example(name);
  // jsdom never settles the pointer-events styles that open menus put on the page.
  const user = userEvent.setup({ pointerEventsCheck: 0 });
  return {
    user,
    ...render(
      <TooltipProvider>
        <Example />
      </TooltipProvider>,
    ),
  };
}
