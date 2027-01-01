// The showcase's API in its tests (#51): the showcase's tables read every page from `/showcase-datasets/:id`, which
// sorts, filters and searches on the server, so a test checks what a table asks for and shows what comes back. The
// fake stands behind `fetch`, as the API would: the table's real adapter, cache and cancellation run unchanged. What
// each query answers is the test's to say; the API's own tests check that it sorts, filters and searches rightly.

import { type GridPage, type GridQuery, GridQuerySchema, gridContract, type ShowcaseRow } from "@repo/contracts";
import { type AdminClient, AdminApiProvider, createAdminClient } from "@repo/query/admin";
import { TooltipProvider } from "@repo/ui/components/tooltip";
import * as React from "react";

import { FakeApi, failure, type ReceivedCall, success } from "../../../../packages/query/test/fake-api";

/** One grid query a table sent, with the dataset it named. */
export interface AskedQuery {
  readonly datasetId: string;
  readonly query: GridQuery;
}

/** Answers one query of a dataset: the page to send, or `null` for a dataset the test does not know (a 404). */
export type ShowcaseAnswer = (asked: AskedQuery) => GridPage<ShowcaseRow> | null;

/** What a test that does not say answers: no rows, so an example renders its empty table. */
export const NO_ROWS: ShowcaseAnswer = (): GridPage<ShowcaseRow> => ({ rows: [], total: 0, nextCursor: null });

const PAGE_PATH = /^\/showcase-datasets\/([a-z0-9-]+)$/u;

/** A client over a fake API that answers each page query with `answer`, and records the queries in `asked`. */
function fakeClient(answer: ShowcaseAnswer, asked: AskedQuery[]): { api: FakeApi; client: AdminClient } {
  const api = new FakeApi((call: ReceivedCall): Response => {
    const datasetId = PAGE_PATH.exec(call.path)?.at(1);
    if (call.method !== "QUERY" || datasetId === undefined)
      return failure("NOT_FOUND", `No fake for ${call.method} ${call.path}`);
    const query = GridQuerySchema.parse(call.body);
    asked.push({ datasetId, query });
    const page = answer({ datasetId, query });
    return page === null
      ? failure("NOT_FOUND", "This dataset does not exist")
      : success(gridContract.showcaseDatasets.page, page);
  });
  const client = createAdminClient({ baseUrl: "https://api.test", fetch: api.fetch, onChangeFailed: (): void => undefined });
  return { api, client };
}

/** The providers the app's root gives every example, over a fake API made once per mount. */
export function ShowcaseApiProvider(props: {
  readonly answer: ShowcaseAnswer;
  readonly asked?: AskedQuery[];
  readonly children: React.ReactNode;
}): React.ReactElement {
  const { answer, asked, children } = props;
  const [client] = React.useState((): AdminClient => fakeClient(answer, asked ?? []).client);
  return (
    <AdminApiProvider client={client}>
      <TooltipProvider>{children}</TooltipProvider>
    </AdminApiProvider>
  );
}

/** The fake API's record of the queries, and the providers to render under. */
export interface ShowcaseApiFake {
  readonly asked: AskedQuery[];
  readonly Providers: (props: { readonly children: React.ReactNode }) => React.ReactElement;
}

/** The API of the showcase's datasets, answering each page query with `answer`. */
export function fakeShowcaseApi(answer: ShowcaseAnswer): ShowcaseApiFake {
  const asked: AskedQuery[] = [];
  /** The providers, over this fake. */
  const Providers = ({ children }: { readonly children: React.ReactNode }): React.ReactElement => (
    <ShowcaseApiProvider answer={answer} asked={asked}>
      {children}
    </ShowcaseApiProvider>
  );
  return { asked, Providers };
}
