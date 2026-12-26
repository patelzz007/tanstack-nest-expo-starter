import { TooltipProvider } from '@repo/ui/components/tooltip';
import { render, type RenderResult } from '@testing-library/react';
import type { ReactElement } from 'react';

type ExampleModule = Record<'Pattern', () => ReactElement>;

const modules = import.meta.glob<ExampleModule>(
  '../src/components/examples/c-{avatar,badge,button-group,collapsible,command,date-selector,frame,hover-card,marker,number-field,separator,spinner}-*.tsx',
  { eager: true },
);

/** Renders `src/components/examples/<name>.tsx` with the providers the app gives it. */
export function renderExample(name: string): RenderResult {
  const module = modules[`../src/components/examples/${name}.tsx`];
  if (!module) throw new Error(`No example named ${name}`);
  const { Pattern } = module;
  return render(
    <TooltipProvider delay={0}>
      <Pattern />
    </TooltipProvider>,
  );
}

/** The elements that carry a `data-slot`, in document order. */
export function slots(name: string): Element[] {
  return [...document.body.querySelectorAll(`[data-slot="${name}"]`)];
}
