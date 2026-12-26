import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { familyNames, getExamples } from "../../lib/examples";

export const Route = createFileRoute("/components/")({ component: ComponentIndex });

/** Lists the component families with the number of examples in each. */
function ComponentIndex(): ReactElement {
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-4 p-6">
      <h1 className="text-2xl font-semibold">Components</h1>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {familyNames.map((family) => (
          <li key={family}>
            <Link
              to="/components/$family"
              params={{ family }}
              className="flex justify-between gap-2 rounded-lg border p-3 text-sm transition-colors hover:bg-muted"
            >
              <span>{family}</span>
              <span className="text-muted-foreground">{getExamples(family).length}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
