import { Spinner } from '@repo/ui/components/spinner';
import { CatchBoundary, type ErrorComponentProps } from '@tanstack/react-router';
import { Suspense, type ReactElement } from 'react';

import type { Example } from '../lib/examples';

/** Names the failure of one example; a thrown value need not be an `Error`. */
function RenderError({ error }: ErrorComponentProps): ReactElement {
  const message = error instanceof Error ? error.message : String(error);

  return <p className="text-sm text-destructive">Failed to render: {message}</p>;
}

/** Previews one example behind its own error and loading boundaries, so one cannot break the rest. */
export function ExampleCard({ name, Component }: Example): ReactElement {
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <h2 className="text-xs text-muted-foreground">{name}</h2>
      <div className="flex min-h-40 items-center justify-center overflow-auto rounded-lg border p-6">
        <CatchBoundary getResetKey={() => name} errorComponent={RenderError}>
          <Suspense fallback={<Spinner />}>
            <Component />
          </Suspense>
        </CatchBoundary>
      </div>
    </section>
  );
}
