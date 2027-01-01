import type { ShowcaseDatasetMeta } from "@repo/contracts";
import { Suspense, type ReactElement, type ReactNode } from "react";

import { NO_ROWS, ShowcaseApiProvider, type ShowcaseAnswers } from "./fake-showcase-api";
import { analyticsOf } from "./stored-analytics";
import { storedDataset } from "./stored-showcase-data";

/** The description of any dataset the default API is asked for: empty, with no key figures or hints. */
function emptyMeta(id: string): ShowcaseDatasetMeta {
  return {
    id,
    rowId: "id",
    total: 0,
    fields: [],
    scenario: { id, number: "0", title: id, catalogue: "example", entry: "DataTable", preset: "records" },
    columns: [],
    kpis: [],
    workbook: null,
  };
}

const EMPTY_ANSWERS: ShowcaseAnswers = {
  meta: emptyMeta,
  facets: ({ request }) => ({ facets: request.fields.map((field) => ({ field, values: [], otherCount: 0 })) }),
  // The groups and totals of no rows, over the stored dataset's fields.
  analytics: ({ datasetId, request }) => analyticsOf(storedDataset(datasetId).meta, [], request),
};

/**
 * The providers the app's root gives every example (a test that reads a toast mounts the viewport itself), with a fake
 * API whose datasets hold no rows, no key figures and no counts, under a Suspense boundary as the preview frame
 * gives (an example that reads its description waits for it): a test that reads rows gives its own answer
 * (`fakeShowcaseApi`). Use as a Testing Library wrapper.
 */
export function UiKitTestProviders({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <ShowcaseApiProvider answer={NO_ROWS} answers={EMPTY_ANSWERS}>
      <Suspense fallback={null}>{children}</Suspense>
    </ShowcaseApiProvider>
  );
}
