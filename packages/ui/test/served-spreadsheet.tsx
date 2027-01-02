// A Spreadsheet over a fake server (#51, round 2: a Spreadsheet takes no `data`): the rows a test holds are served
// through `fakeGrid`, in the order the test gives them, the way a sheet the API stores reads (its formulas name cells
// by position, so the server keeps the order). The fake says it sorts, filters and searches nothing, as a workbook
// sheet's port does, so the sheet shows no query bar; `served.queries` gives the fake's own capabilities back.
//
// The fake is made once per rows: a re-render with the same rows reads the same fake, and new rows (a write the test
// stands in for) are a new server answer.

import type { GridQueryCapabilities, GridQueryPort } from "@repo/ui-kit-logic";
import { Spreadsheet, type SpreadsheetProps } from "@repo/ui/components/spreadsheet";
import type * as React from "react";
import { useMemo, useState } from "react";

import { fakeGrid, type FakeGridOptions } from "./grid-fake";

/** How the fake server of {@link ServedSpreadsheet} reads the rows. */
export interface ServedSpreadsheetOptions extends FakeGridOptions {
  /** Whether the port says it sorts, filters and searches, so the sheet shows its query bar. No unless set. */
  readonly queries?: boolean;
}

/** The props of {@link ServedSpreadsheet}: a Spreadsheet's, with the rows its fake server holds. */
export type ServedSpreadsheetProps<TRow extends object> = Omit<SpreadsheetProps<TRow>, "source"> & {
  /** The rows the fake server holds, in the sheet's order. */
  readonly rows: readonly TRow[];
  /** How the fake server reads them. */
  readonly served?: ServedSpreadsheetOptions;
};

/** What a port over a sheet in a fixed order does itself: nothing but hand the rows over. */
const FIXED_ORDER: GridQueryCapabilities = { sorting: false, filtering: false, search: false, grouping: false, totals: false };

/** A Spreadsheet whose rows come from a fake server over `rows`. */
export function ServedSpreadsheet<TRow extends object>(props: ServedSpreadsheetProps<TRow>): React.JSX.Element {
  const { rows, served, ...sheet } = props;
  // How the server reads the rows is read once, as a server is set up once.
  const [options] = useState((): ServedSpreadsheetOptions => ({ ...served, keepOrder: served?.keepOrder ?? true }));
  const source = useMemo((): GridQueryPort<TRow> => {
    const port = fakeGrid(rows, options).source;
    return options.queries === true ? port : { ...port, capabilities: FIXED_ORDER };
  }, [rows, options]);
  return <Spreadsheet<TRow> {...sheet} source={source} />;
}
