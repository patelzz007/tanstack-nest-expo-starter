import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import type { ReactElement } from 'react';

import { ExampleCard } from '../../components/example-card';
import { getExamples } from '../../lib/examples';

export const Route = createFileRoute('/components/$family')({
  loader: ({ params }) => {
    if (getExamples(params.family).length === 0) throw notFound();
  },
  component: ComponentFamily,
});

/** Lists every example of one component family. */
function ComponentFamily(): ReactElement {
  const { family } = Route.useParams();

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 p-6">
      <Link to="/components" className="text-sm text-muted-foreground underline">
        All components
      </Link>
      <h1 className="text-2xl font-semibold">{family}</h1>
      {getExamples(family).map((example) => (
        <ExampleCard key={example.name} {...example} />
      ))}
    </main>
  );
}
