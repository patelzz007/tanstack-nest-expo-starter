import type { GridPage, ShowcaseRow } from "@repo/contracts";
import { act, fireEvent, screen } from "@testing-library/react-native";
import type { TestInstance } from "test-renderer";

import { STORED_ROWS, type AskedQuery, type ShowcaseApiRecord } from "../../../../test/fake-showcase-api";
import { fakeDeviceBoundaries, renderShowcaseExample, settle } from "../../../../test/showcase-example";
import { DataGrid22Example } from "../examples/data-grid/data-grid-22";
import { DataTable14Example } from "../examples/data-table/data-table-14";
import { Trace5Example } from "../examples/trace/trace-5";

/** Long enough for Trace5Example to apply every change, one step at a time. */
const APPLY_MS = 10_000;
const APPLY_TICK_MS = 500;

/** The first of `nodes` (the toolbar's control comes before the column's of the same name). */
function firstOf(nodes: readonly TestInstance[]): TestInstance {
  const [node] = nodes;
  if (node === undefined) {
    throw new Error("Nothing matched");
  }
  return node;
}

beforeEach((): void => {
  jest.useFakeTimers();
  fakeDeviceBoundaries();
});

afterEach((): void => {
  jest.useRealTimers();
});

describe("the data table's full example, used", () => {
  it("marks the selected rows done, then every matching row, on the server", async () => {
    const records: ShowcaseApiRecord[] = [];
    await renderShowcaseExample(<DataTable14Example />, "example", {
      record: (record: ShowcaseApiRecord): void => {
        records.push(record);
      },
    });
    await settle();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Select Cover page" }));
    await fireEvent.press(screen.getByRole("button", { name: "Mark as done" }));
    await settle();
    expect(screen.getByText("Marked 1 section as done")).toBeOnTheScreen();

    // Every matching row: the action asks for the count first, then reads the rows by the table's query.
    await fireEvent.press(screen.getByRole("checkbox", { name: "Select all" }));
    await fireEvent.press(screen.getByRole("button", { name: /^Select all \d+ rows$/u }));
    await fireEvent.press(screen.getByRole("button", { name: "Mark as done" }));
    await settle();
    await fireEvent.press(screen.getByRole("button", { name: /^Mark as done \d+ rows$/u }));
    await settle();
    expect(records.at(0)?.changes.length).toBeGreaterThan(10);

    await fireEvent.press(screen.getByRole("checkbox", { name: "Select all" }));
    await fireEvent.press(screen.getByRole("button", { name: "Delete selected" }));
    await settle();
    expect(screen.getByText("This is a demo: no data was removed.")).toBeOnTheScreen();
  });

  it("says the server refused the selected rows", async () => {
    await renderShowcaseExample(<DataTable14Example />, "example", { refuseChanges: true });
    await settle();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Select Cover page" }));
    await fireEvent.press(screen.getByRole("button", { name: "Mark as done" }));
    await settle();
    expect(screen.getByText("Could not mark 1 section")).toBeOnTheScreen();
  });

  it("edits a cell on the server, and says a move it cannot keep", async () => {
    const records: ShowcaseApiRecord[] = [];
    await renderShowcaseExample(<DataTable14Example />, "example", {
      record: (record: ShowcaseApiRecord): void => {
        records.push(record);
      },
    });
    await settle();
    await fireEvent.press(firstOf(screen.getAllByRole("button", { name: "Eddie Lake" })));
    const field = screen.getByDisplayValue("Eddie Lake");
    await fireEvent.changeText(field, "Mia Wong");
    await fireEvent(field, "blur");
    await settle();
    expect(records.at(0)?.changes.at(0)?.body).toEqual(expect.objectContaining({ changes: { reviewer: "Mia Wong" } }));
    expect(firstOf(screen.getAllByRole("button", { name: "Mia Wong" }))).toBeOnTheScreen();

    await fireEvent(screen.getByLabelText("Reorder Cover page"), "accessibilityAction", {
      nativeEvent: { actionName: "down" },
    });
    await settle();
    expect(screen.getByText("A demo: the server keeps its order.")).toBeOnTheScreen();
  });
});

/** The stored rows, and none for a search: the server finds no one (the fake itself searches nothing). */
function noOneForASearch(asked: AskedQuery, rows: readonly ShowcaseRow[] | undefined): GridPage<ShowcaseRow> | null {
  return asked.query.search === "" ? STORED_ROWS(asked, rows) : { rows: [], total: 0, nextCursor: null };
}

describe("the data grid's members example, used", () => {
  it("filters by status and search, selects rows, and blocks, unblocks, copies and removes a member", async () => {
    await renderShowcaseExample(<DataGrid22Example />, "example", { answer: noOneForASearch });
    const member = String(firstOf(screen.getAllByRole("button", { name: /^Actions for /u })).props.accessibilityLabel).replace(
      "Actions for ",
      "",
    );

    const choose = async (label: string): Promise<void> => {
      await fireEvent.press(screen.getByRole("button", { name: `Actions for ${member}` }));
      await settle();
      await fireEvent.press(screen.getByRole("menuitem", { name: label }));
      await settle();
    };
    await choose("Block");
    await choose("Unblock");
    await choose("Copy email");
    await choose("Remove");
    expect(screen.getByText(`A demo: ${member} was not removed`)).toBeOnTheScreen();

    await fireEvent.press(firstOf(screen.getAllByRole("checkbox", { name: "Select row" })));
    expect(screen.getByText("1 selected")).toBeOnTheScreen();

    await fireEvent.press(firstOf(screen.getAllByRole("button", { name: "Status" })));
    await settle();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Active" }));
    await settle();
    await fireEvent.press(firstOf(screen.getAllByRole("button", { name: "Status" })));
    await settle();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Active" }));
    await settle();
    await fireEvent.changeText(screen.getByLabelText("Search members"), "zzz-no-one");
    await settle();
    expect(screen.getByText("No members match.")).toBeOnTheScreen();
  });
});

describe("the trace's plan example, used", () => {
  it("applies every change in turn, plans again, and can be denied", async () => {
    await renderShowcaseExample(<Trace5Example />);
    await fireEvent.press(screen.getByRole("button", { name: "Apply" }));
    for (let elapsed = 0; elapsed < APPLY_MS; elapsed += APPLY_TICK_MS) {
      await act((): void => {
        jest.advanceTimersByTime(APPLY_TICK_MS);
      });
    }
    await fireEvent.press(screen.getByRole("button", { name: "Plan again" }));
    await fireEvent.press(screen.getByRole("button", { name: "Deny" }));
    expect(screen.getByRole("button", { name: "Plan again" })).toBeOnTheScreen();
  });
});
