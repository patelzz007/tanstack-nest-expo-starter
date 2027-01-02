import type { GridQuery } from "@repo/contracts";
import { emptyGridQuery, gridErr, gridOk, type GridQueryPort } from "@repo/ui-kit-logic";
import { act, fireEvent, screen } from "@testing-library/react-native";

import type { ShowcaseApiRecord } from "../../../../../../test/fake-showcase-api";
import { fakeDeviceBoundaries, renderShowcaseExample, settle } from "../../../../../../test/showcase-example";
import { DataTable4Example, selectedCount } from "../data-table-4";
import { DataTable6Example } from "../data-table-6";
import { DataTable7Example, reorderMessage, sayReorder } from "../data-table-7";
import { DataTable9Example } from "../data-table-9";
import { DataTable11Example, demoSource } from "../data-table-11";
import { byPlace, DataTableDont1Example } from "../data-table-dont-1";
import type { DocumentSection } from "../data-table-sample";

const SECTION: DocumentSection = {
  id: 1,
  header: "Cover page",
  type: "Cover page",
  status: "In Process",
  target: 18,
  limit: 5,
  reviewer: "Eddie Lake",
};
const OTHER: DocumentSection = { ...SECTION, id: 2, header: "Table of contents" };
const QUERY: GridQuery = emptyGridQuery(5);

/** A fake API's record, caught when the example mounts. */
function recorder(): { readonly take: (record: ShowcaseApiRecord) => void; readonly record: () => ShowcaseApiRecord } {
  const held: ShowcaseApiRecord[] = [];
  return {
    take: (record: ShowcaseApiRecord): void => {
      held.push(record);
    },
    record: (): ShowcaseApiRecord => {
      const [record] = held;
      if (record === undefined) throw new Error("The fake API was not made");
      return record;
    },
  };
}

/** Lets the loads that are ready settle. */
async function flush(): Promise<void> {
  await act(async (): Promise<void> => {
    await Promise.resolve();
  });
}

beforeEach((): void => {
  jest.useFakeTimers();
  fakeDeviceBoundaries();
});

afterEach((): void => {
  jest.useRealTimers();
});

describe("the data table examples' helpers", () => {
  it("says which row moved, and where, or nothing for no move", () => {
    expect(reorderMessage([SECTION, OTHER], 0, 1)).toBe("“Cover page” after “Table of contents”");
    expect(reorderMessage([SECTION, OTHER], 1, 0)).toBe("“Table of contents” before “Cover page”");
    expect(reorderMessage([SECTION, OTHER], 1, 1)).toBeNull();
    expect(reorderMessage([SECTION], 0, 4)).toBeNull();
  });

  it("says a move, and nothing for a move to the same place", () => {
    const say = jest.fn();
    sayReorder(say, [SECTION, OTHER], 0, 0);
    expect(say).not.toHaveBeenCalled();
    sayReorder(say, [SECTION, OTHER], 0, 1);
    expect(say).toHaveBeenCalledWith("Moved “Cover page” after “Table of contents”");
  });

  it("counts the ticked rows, or every matching row", () => {
    expect(selectedCount([SECTION], { selectAllPages: false, totalMatchingRows: 30 })).toBe(1);
    expect(selectedCount([SECTION], { selectAllPages: true, totalMatchingRows: 30 })).toBe(30);
  });

  it("answers as each demo state has it", async () => {
    const real: GridQueryPort<DocumentSection> = {
      capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
      load: async () => gridOk({ rows: [SECTION], total: 1, nextCursor: null }),
    };
    expect(demoSource(real, "loaded")).toBe(real);
    expect(await demoSource(real, "empty").load(QUERY, {})).toEqual(gridOk({ rows: [], total: 0, nextCursor: null }));
    const failingOnce = demoSource(real, "error");
    expect(await failingOnce.load(QUERY, {})).toEqual(expect.objectContaining({ ok: false }));
    expect(await failingOnce.load(QUERY, {})).toEqual(gridOk({ rows: [SECTION], total: 1, nextCursor: null }));
    const slow = demoSource(real, "slow").load(QUERY, {});
    await act(async (): Promise<void> => {
      jest.advanceTimersByTime(1_500);
      await Promise.resolve();
    });
    expect(await slow).toEqual(gridOk({ rows: [SECTION], total: 1, nextCursor: null }));
    let answered = false;
    void demoSource(real, "loading")
      .load(QUERY, {})
      .then((): void => {
        answered = true;
      });
    await flush();
    expect(answered).toBe(false);
  });
});

describe("byPlace", () => {
  it("gives each row its place on its page, and passes a failure on", async () => {
    const ok: GridQueryPort<DocumentSection> = {
      capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
      load: async () => gridOk({ rows: [SECTION, OTHER], total: 2, nextCursor: null }),
    };
    const failing: GridQueryPort<DocumentSection> = {
      ...ok,
      load: async () => gridErr({ code: "unavailable", message: "Down" }),
    };
    expect(await byPlace(ok).load(QUERY, {})).toEqual(
      gridOk({
        rows: [
          { ...SECTION, place: 0 },
          { ...OTHER, place: 1 },
        ],
        total: 2,
        nextCursor: null,
      }),
    );
    expect(await byPlace(failing).load(QUERY, {})).toEqual(gridErr({ code: "unavailable", message: "Down" }));
  });
});

describe("the data table examples, over the API", () => {
  it("asks the API for each page and each sort (9)", async () => {
    const api = recorder();
    await renderShowcaseExample(<DataTable9Example />, "example", { record: api.take });
    await settle();
    expect(screen.getByText("Table of contents")).toBeOnTheScreen();
    expect(api.record().asked.at(0)).toEqual(
      expect.objectContaining({ datasetId: "mobile-sections", query: expect.objectContaining({ sorting: [] }) }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Target" }));
    await settle();
    expect(api.record().asked.at(-1)?.query.sorting).toEqual([{ field: "target", direction: "asc", nulls: "last" }]);
  });

  it("tracks the rows by their place on the page (don't 1)", async () => {
    await renderShowcaseExample(<DataTableDont1Example />);
    await settle();
    expect(screen.getByText("Table of contents")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Select Cover page" }));
    expect(screen.getByRole("checkbox", { name: "Select Cover page" })).toBeChecked();
  });

  it("marks the ticked rows done on the server (4)", async () => {
    const api = recorder();
    await renderShowcaseExample(<DataTable4Example />, "example", { record: api.take });
    await settle();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Select Cover page" }));
    await fireEvent.press(screen.getByRole("button", { name: "Mark as done" }));
    await settle();
    expect(api.record().changes).toEqual([
      { path: "mobile-sections/1", body: expect.objectContaining({ changes: { status: "Done" } }) },
    ]);
    expect(screen.getByText("Marked 1 as done")).toBeOnTheScreen();
  });

  it("says the server refused the ticked rows (4)", async () => {
    await renderShowcaseExample(<DataTable4Example />, "example", { refuseChanges: true });
    await settle();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Select Cover page" }));
    await fireEvent.press(screen.getByRole("button", { name: "Mark as done" }));
    await settle();
    expect(screen.getByText("Could not mark 1")).toBeOnTheScreen();
  });

  it("sends an edit to the server (6)", async () => {
    const api = recorder();
    await renderShowcaseExample(<DataTable6Example />, "example", { record: api.take });
    await settle();
    await fireEvent.press(screen.getByRole("button", { name: "Cover page" }));
    const input = screen.getByDisplayValue("Cover page");
    await fireEvent.changeText(input, "Front cover");
    await fireEvent(input, "submitEditing");
    await settle();
    expect(api.record().changes.at(0)).toEqual(
      expect.objectContaining({
        path: "mobile-sections/1",
        body: expect.objectContaining({ changes: { header: "Front cover" } }),
      }),
    );
  });

  it("says a move it cannot keep (7)", async () => {
    await renderShowcaseExample(<DataTable7Example />);
    await settle();
    const [handle] = screen.getAllByLabelText(/^Reorder /u);
    if (handle === undefined) throw new Error("No row has a handle");
    await fireEvent(handle, "accessibilityAction", { nativeEvent: { actionName: "down" } });
    await settle();
    expect(screen.getByText("A demo: the server keeps its order.")).toBeOnTheScreen();
  });

  it("shows skeleton rows, then rows, then an error (11)", async () => {
    await renderShowcaseExample(<DataTable11Example />);
    await settle();
    expect(screen.queryByText("Table of contents")).toBeNull();
    await fireEvent.press(screen.getByRole("radio", { name: "Rows" }));
    await settle();
    expect(screen.getByText("Table of contents")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("radio", { name: "Error" }));
    await settle();
    expect(screen.getAllByText("The sections could not be loaded. Try again in a moment.").length).toBeGreaterThan(0);
  });
});
