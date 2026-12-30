import type { ReactElement } from "react";

import { FeaturePreview } from "../features/showcase/feature-preview";
import type { Example } from "../lib/examples";

/** One example under its name. */
export function ExampleCard({ name, Component }: Example): ReactElement {
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <h2 className="text-xs text-muted-foreground">{name}</h2>
      <div className="flex min-h-40 items-center justify-center overflow-auto rounded-lg border p-6">
        <FeaturePreview name={name} render={(): ReactElement => <Component />} />
      </div>
    </section>
  );
}
