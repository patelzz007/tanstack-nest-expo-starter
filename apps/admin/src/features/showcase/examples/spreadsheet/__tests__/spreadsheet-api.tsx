// The API the Spreadsheet examples read, faked: every dataset as the API stores it (the budget, its draft, the quote's
// workbook and the stored lines), one page per query, each write kept as the API keeps it. The real API's sorting,
// filtering and search are tested in apps/api; an example's test checks what its sheet asks and shows.
import { Suspense, type ReactElement, type ReactNode } from "react";

import { liveExamplesApi, type LiveShowcaseApi } from "../../../../../../test/showcase/live-showcase-api";

/** The fake API of the Spreadsheet examples, with its record of the queries and the saves. */
export function sheetApi(): LiveShowcaseApi & { readonly Wrapper: (props: { readonly children: ReactNode }) => ReactElement } {
  const fake = liveExamplesApi();
  /** The app's providers over the fake, under a Suspense boundary as the preview frame gives. */
  const Wrapper = ({ children }: { readonly children: ReactNode }): ReactElement => (
    <fake.Providers>
      <Suspense fallback={null}>{children}</Suspense>
    </fake.Providers>
  );
  return { ...fake, Wrapper };
}
