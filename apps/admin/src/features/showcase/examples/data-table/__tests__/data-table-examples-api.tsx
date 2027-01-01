// The numbered DataTable examples' and the recipes' tests over the API's own data (#51): each example reads its
// dataset from `/showcase-datasets/:id`, so its tests answer from the rows the API stores for every dataset
// (apps/api/src/contexts/showcase-datasets/data), through the same plain stand-in for the API's query executor as the
// advanced scenarios' tests. A test checks what a table asks for and what it shows; the API's tests check the executor.

import type { GridPage, ShowcaseRow } from "@repo/contracts";
import type { DocumentSectionRow } from "@repo/contracts/showcase";
import { DocumentSectionRowSchema } from "@repo/contracts/showcase";
import { render, type RenderResult, screen, waitFor } from "@testing-library/react";
import { Suspense } from "react";
import type * as React from "react";
import { expect } from "vite-plus/test";

import {
  type AskedAnalytics,
  type AskedFacets,
  type AskedQuery,
  fakeShowcaseApi,
  type ShowcaseAnswers,
  type ShowcaseApiFake,
  ShowcaseApiProvider,
} from "../../../../../../test/showcase/fake-showcase-api";
import { analyticsOf, exportOf, treePageOf } from "../../../../../../test/showcase/stored-analytics";
import {
  facetsOf,
  pageOf,
  searchedFields,
  storedDataset,
  storedRows,
} from "../../../../../../test/showcase/stored-showcase-data";

/** The stand-in's answers over every stored dataset: pages, counts, descriptions and the API's own analytics. */
const STORED_ANSWERS: ShowcaseAnswers = {
  meta: (datasetId: string) => storedDataset(datasetId).meta,
  facets: ({ datasetId, request }: AskedFacets) => facetsOf(storedDataset(datasetId).rows, request, searchedFields(datasetId)),
  analytics: ({ datasetId, request }: AskedAnalytics) => {
    const { meta, rows } = storedDataset(datasetId);
    return analyticsOf(meta, rows, request);
  },
  export: ({ datasetId, request }) => {
    const { meta, rows } = storedDataset(datasetId);
    return exportOf(meta, rows, request);
  },
};

/** The page a query of any stored dataset is answered with: of a tree, the level it asks for, as the API reads it. */
function answerStored({ datasetId, query }: AskedQuery): GridPage<ShowcaseRow> {
  const { meta, rows, parentField } = storedDataset(datasetId);
  if (parentField !== null) return treePageOf(meta, parentField, rows, query);
  return pageOf(rows, query, searchedFields(datasetId));
}

/** An API over every dataset it stores; `answers` replaces any of its answers. What the tables asked is recorded. */
export function examplesApi(answers: ShowcaseAnswers = {}): ShowcaseApiFake {
  return fakeShowcaseApi(answerStored, { ...STORED_ANSWERS, ...answers });
}

/** The providers the app's root gives an example, over the API of every stored dataset, made once per mount. */
export function ExamplesApiProviders({ children }: { readonly children: React.ReactNode }): React.ReactElement {
  return (
    <ShowcaseApiProvider answer={answerStored} answers={STORED_ANSWERS}>
      {children}
    </ShowcaseApiProvider>
  );
}

/** The twenty proposal sections the API stores, in their stored order. */
export const STORED_SECTIONS: readonly DocumentSectionRow[] = storedRows("document-sections", DocumentSectionRowSchema);

/** Waits until a table of the example has drawn the first page the API sent. */
export async function rowsArrived(): Promise<void> {
  await waitFor((): void => {
    expect(document.querySelector("tbody tr[data-row-id], [data-slot='data-table-card']")).not.toBeNull();
  });
}

/**
 * Renders an example over the API of every stored dataset (or over `wrapper`, a fake that records what was asked),
 * inside the preview frame's Suspense boundary (an example that waits for its rows or its description suspends), and
 * waits for its first rows.
 */
export async function renderWithRows(
  element: React.ReactElement,
  wrapper: ShowcaseApiFake["Providers"] = ExamplesApiProviders,
): Promise<RenderResult> {
  const view = render(<Suspense fallback="Loading the dataset">{element}</Suspense>, { wrapper });
  await rowsArrived();
  return view;
}

/** Renders an example that waits for its rows (the analytics shim), and waits for the table (or grouped treegrid) named `name`. */
export async function renderSuspended(element: React.ReactElement, name: string): Promise<RenderResult> {
  const view = render(<Suspense fallback="Loading the dataset">{element}</Suspense>, { wrapper: ExamplesApiProviders });
  await waitFor((): void => {
    expect(screen.queryByRole("treegrid", { name }) ?? screen.queryByRole("table", { name })).not.toBeNull();
  });
  return view;
}

/** Waits until a table of the example shows what the API sent: its rows, or its empty message. */
export async function tableSettled(): Promise<void> {
  await waitFor((): void => {
    expect(document.querySelector("[data-slot='data-table'] [aria-busy='true']")).toBeNull();
    expect(document.querySelector("tbody tr")).not.toBeNull();
  });
}
