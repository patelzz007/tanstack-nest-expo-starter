import { Spinner } from '@repo/ui/components/spinner';
import { CatchBoundary } from '@tanstack/react-router';
import { Suspense } from 'react';

import type { Example } from '../lib/examples';

function RenderError({ error }: { error: unknown }) {
  const message = error instanceof Error ? error.message : String(error);

  return <p className="text-sm text-destructive">Failed to render: {message}</p>;
}

export function ExampleCard({ name, Component }: Example) {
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
