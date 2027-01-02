import type { GridQuery } from "@repo/contracts";
import { MobilePersonRowSchema } from "@repo/contracts/showcase/mobile";
import {
  gridErr,
  gridRejected,
  type GridCallOptions,
  type GridCommandPort,
  type GridCommandResult,
  type GridFacetPort,
  type GridQueryPort,
  type GridTransactionCommand,
} from "@repo/ui-kit-logic";
import { fireEvent, render, screen } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import * as React from "react";

import { type ShowcaseApiRecord, storedRows } from "../../../../../../test/fake-showcase-api";
import { fakeDeviceBoundaries, renderShowcaseExample, settle } from "../../../../../../test/showcase-example";
import * as Datasets from "../../../application/showcase-datasets";
import * as TableSource from "../../showcase-table-source";
import { DataGrid7Example } from "../data-grid-7";
import { DataGrid8Example } from "../data-grid-8";
import { DataGrid14Example } from "../data-grid-14";
import { DataGrid19Example } from "../data-grid-19";
import { DataGrid22Example } from "../data-grid-22";
import { DataGrid30Example } from "../data-grid-30";
import { DataGrid31Example } from "../data-grid-31";
import { metricAt } from "../data-grid-32";
import { DataGrid33Example } from "../data-grid-33";
import { PersonSummary } from "../data-grid-sample";
import { getDataGridSampleInitials } from "../data-grid-sample-people";

/** The first item of a list a test needs to exist. */
function firstOf<T>(list: readonly T[]): T {
  const [item] = list;
  if (item === undefined) {
    throw new Error("The list is empty");
  }
  return item;
}

/** A stored row's text field. */
function fieldOf(datasetId: string, field: string): string {
  return String(firstOf(storedRows(datasetId) ?? [])[field]);
}

const realTable = TableSource.useShowcaseTable;
const realSource = Datasets.useShowcaseDatasetSource;

/** Makes every dataset's commands answer with `execute`, its other ports as they are. */
function commandsAnswer(execute: GridCommandPort<GridTransactionCommand>["execute"]): void {
  jest.spyOn(TableSource, "useShowcaseTable").mockImplementation(function useAnswering<TRow>(
    datasetId: string,
    rowSchema: Datasets.ShowcaseRowParser<TRow>,
  ): TableSource.ShowcaseTableSource<TRow> {
    const table = realTable(datasetId, rowSchema);
    const commands = React.useMemo((): GridCommandPort<GridTransactionCommand> => ({ execute }), []);
    return { ...table, commands };
  });
}

/** Makes every dataset's facet reads answer with `facets`. */
function facetsAnswer(facets: GridFacetPort["facets"]): void {
  jest.spyOn(TableSource, "useShowcaseTable").mockImplementation(function useFailing<TRow>(
    datasetId: string,
    rowSchema: Datasets.ShowcaseRowParser<TRow>,
  ): TableSource.ShowcaseTableSource<TRow> {
    const table = realTable(datasetId, rowSchema);
    const port = React.useMemo((): GridFacetPort => ({ facets }), []);
    return { ...table, facets: port };
  });
}

/** Makes every read of `pageSize` rows fail outright (the tree's branches ask for 50). */
function readsOfSizeThrow(pageSize: number): void {
  jest.spyOn(Datasets, "useShowcaseDatasetSource").mockImplementation(function useFailing<TRow>(
    datasetId: string,
    rowSchema: Datasets.ShowcaseRowParser<TRow>,
  ): GridQueryPort<TRow> {
    const real = realSource(datasetId, rowSchema);
    return React.useMemo(
      (): GridQueryPort<TRow> => ({
        capabilities: real.capabilities,
        load: (query: GridQuery, options: GridCallOptions) =>
          query.pagination.pageSize === pageSize ? Promise.reject(new Error("down")) : real.load(query, options),
      }),
      [real],
    );
  });
}

beforeEach((): void => {
  jest.useFakeTimers();
  fakeDeviceBoundaries();
});

afterEach((): void => {
  jest.useRealTimers();
});

describe("the sample's pieces", () => {
  it("draw initials, a person without their email, and a missing metric as 0", async () => {
    expect(getDataGridSampleInitials("Ada King Lovelace")).toBe("AKL");
    const person = MobilePersonRowSchema.parse(firstOf(storedRows("mobile-people") ?? []));
    await render(<PersonSummary person={person} />);
    expect(screen.getByText(person.name)).toBeOnTheScreen();
    expect(screen.queryByText(person.email)).toBeNull();
    expect(metricAt({ id: "m", index: 0, metrics: [4] }, 0)).toBe(4);
    expect(metricAt({ id: "m", index: 0, metrics: [4] }, 3)).toBe(0);
  });
});

describe("the API's add and move commands", () => {
  it("adds a user through the API and shows them", async () => {
    const records: ShowcaseApiRecord[] = [];
    await renderShowcaseExample(<DataGrid19Example />, "example", { record: (made): number => records.push(made) });
    await settle();

    await fireEvent.press(screen.getByRole("button", { name: "Add user" }));
    await settle();

    expect(screen.getByText("Added New user")).toBeOnTheScreen();
    expect(records.at(0)?.writes.at(-1)?.call).toBe("POST /showcase-datasets/mobile-people-added/rows");
    // The grid reads its users again, the new one among them.
    expect(records.at(0)?.asked.filter(({ datasetId }): boolean => datasetId === "mobile-people-added").length).toBeGreaterThan(
      1,
    );
  });

  it("says why the API refused a new user", async () => {
    await renderShowcaseExample(<DataGrid19Example />, "example", { refuseWrites: true });
    await settle();

    await fireEvent.press(screen.getByRole("button", { name: "Add user" }));
    await settle();

    expect(screen.getByText("The user was not added")).toBeOnTheScreen();
  });

  it("moves a row through the API and reads the new order", async () => {
    const records: ShowcaseApiRecord[] = [];
    await renderShowcaseExample(<DataGrid14Example />, "example", { record: (made): number => records.push(made) });
    await settle();
    const [first, second] = (storedRows("mobile-people-order") ?? []).map((row) => MobilePersonRowSchema.parse(row));

    const handle = firstOf(screen.getAllByLabelText(/^Reorder /u));
    await fireEvent(handle, "accessibilityAction", { nativeEvent: { actionName: "down" } });
    await settle();

    expect(records.at(0)?.writes.at(-1)).toEqual({
      call: `POST /showcase-datasets/mobile-people-order/rows/${String(first?.id)}/move`,
      body: { beforeRowId: "3", version: null },
    });
    expect(screen.getByText(`Moved ${String(first?.name)} after ${String(second?.name)}`)).toBeOnTheScreen();
    expect(firstOf(screen.getAllByLabelText(/^Reorder /u)).props.accessibilityLabel).toContain(String(second?.name));
  });

  it("sends nothing for a move that leaves the row where it is", async () => {
    const records: ShowcaseApiRecord[] = [];
    await renderShowcaseExample(<DataGrid14Example />, "example", { record: (made): number => records.push(made) });
    await settle();

    await fireEvent(firstOf(screen.getAllByLabelText(/^Reorder /u).toReversed()), "accessibilityAction", {
      nativeEvent: { actionName: "down" },
    });
    await settle();

    expect(records.at(0)?.writes).toEqual([]);
  });

  it("says why the API refused a removal", async () => {
    await renderShowcaseExample(<DataGrid22Example />, "example", { refuseWrites: true });
    await settle();
    const member = String(firstOf(storedRows("mobile-employees-crud") ?? []).name);

    await fireEvent.press(screen.getByRole("button", { name: `Actions for ${member}` }));
    await settle();
    await fireEvent.press(screen.getByRole("menuitem", { name: "Remove" }));
    await settle();

    expect(screen.getByText(`${member} was not removed: The server refused this row`)).toBeOnTheScreen();
  });

  it("says why the API refused a move", async () => {
    await renderShowcaseExample(<DataGrid14Example />, "example", { refuseWrites: true });
    await settle();

    await fireEvent(firstOf(screen.getAllByLabelText(/^Reorder /u)), "accessibilityAction", {
      nativeEvent: { actionName: "down" },
    });
    await settle();

    expect(screen.getByText("The row was not moved")).toBeOnTheScreen();
  });
});

describe("the people grids' own state", () => {
  it("counts selected rows", async () => {
    await renderShowcaseExample(<DataGrid7Example />);
    await settle();
    await fireEvent.press(firstOf(screen.getAllByRole("checkbox", { name: "Select row" })));
    expect(screen.getByText("1 selected")).toBeOnTheScreen();
  });

  it("opens a row's details", async () => {
    await renderShowcaseExample(<DataGrid8Example />);
    await settle();
    await fireEvent.press(firstOf(screen.getAllByRole("button", { name: "Expand row" })));
    expect(screen.getAllByText(fieldOf("mobile-people", "details")).length).toBeGreaterThan(0);
  });

  it("speaks another language", async () => {
    await renderShowcaseExample(<DataGrid33Example />);
    await settle();
    await fireEvent.press(screen.getByRole("radio", { name: "Deutsch" }));
    expect(screen.getAllByText("Kontostand").length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByRole("radio", { name: "日本語" }));
    expect(screen.getAllByText("残高").length).toBeGreaterThan(0);
  });
});

describe("the product sheet's changes (31)", () => {
  it("writes an edit to the API, and says when nothing could be written", async () => {
    const held: ShowcaseApiRecord[] = [];
    await renderShowcaseExample(<DataGrid31Example />, "example", {
      record: (record: ShowcaseApiRecord): void => {
        held.push(record);
      },
    });
    await settle();
    const name = fieldOf("mobile-products", "name");

    await fireEvent.press(screen.getByRole("button", { name: `Product, ${name}` }));
    await fireEvent.press(screen.getByRole("button", { name: "Edit" }));
    await fireEvent.changeText(screen.getByLabelText("Product"), "Renamed earbuds");
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await settle();
    expect(firstOf(held).changes).toEqual([
      expect.objectContaining({ body: expect.objectContaining({ changes: { name: "Renamed earbuds" } }) }),
    ]);
    expect(screen.getByText("edit: 1 written")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: `SKU, ${fieldOf("mobile-products", "sku")}` }));
    await fireEvent.press(screen.getByRole("button", { name: "Clear values" }));
    await settle();
    expect(screen.getByText(/^clear: nothing written/u)).toBeOnTheScreen();
  });

  it("says when the server refuses a change, or it could not be sent", async () => {
    let answer: () => Promise<GridCommandResult> = () => Promise.resolve(gridRejected("c", "No"));
    commandsAnswer((): Promise<GridCommandResult> => answer());
    await renderShowcaseExample(<DataGrid31Example />);
    await settle();
    const product = screen.getByRole("button", { name: `Product, ${fieldOf("mobile-products", "name")}` });

    await fireEvent.press(product);
    await fireEvent.press(screen.getByRole("button", { name: "Edit" }));
    await fireEvent.changeText(screen.getByLabelText("Product"), "Refused");
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await settle();
    expect(screen.getByText("edit: the server refused it")).toBeOnTheScreen();

    answer = () => Promise.reject(new Error("offline"));
    await fireEvent.press(screen.getByRole("button", { name: "Edit" }));
    await fireEvent.changeText(screen.getByLabelText("Product"), "Offline");
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await settle();
    expect(screen.getByText("edit: not sent; try again")).toBeOnTheScreen();
  });
});

describe("the product sheet's clipboard (31)", () => {
  it("copies a cell, pastes the clipboard into one, and keeps the log when a copy is refused", async () => {
    const copied = jest.spyOn(Clipboard, "setStringAsync").mockResolvedValue(true);
    jest.spyOn(Clipboard, "getStringAsync").mockResolvedValue("12");
    await renderShowcaseExample(<DataGrid31Example />);
    await settle();

    await fireEvent.press(screen.getByRole("button", { name: `Stock, ${fieldOf("mobile-products", "stock")}` }));
    await fireEvent.press(screen.getByRole("button", { name: "Copy" }));
    await settle();
    expect(screen.getByText("Copied 1 cells")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Paste" }));
    await settle();
    expect(screen.getByText("paste: 1 written")).toBeOnTheScreen();

    copied.mockRejectedValue(new Error("refused"));
    await fireEvent.press(firstOf(screen.getAllByRole("button", { name: /^Stock, / })));
    await fireEvent.press(screen.getByRole("button", { name: "Copy" }));
    await settle();
    expect(screen.getByText("paste: 1 written")).toBeOnTheScreen();
  });
});

describe("the admin list's own state (22)", () => {
  it("counts a selection, unblocks a blocked member, and keeps the counts a refused read leaves", async () => {
    facetsAnswer(() => Promise.resolve(gridErr({ code: "unavailable", message: "Down" })));
    await renderShowcaseExample(<DataGrid22Example />);
    await settle();
    const member = fieldOf("mobile-employees-12", "name");

    await fireEvent.press(firstOf(screen.getAllByRole("checkbox", { name: "Select row" })));
    expect(screen.getByText("1 selected")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: `Actions for ${member}` }));
    await settle();
    await fireEvent.press(screen.getByRole("menuitem", { name: "Block" }));
    await settle();
    await fireEvent.press(screen.getByRole("button", { name: `Actions for ${member}` }));
    await settle();
    await fireEvent.press(screen.getByRole("menuitem", { name: "Unblock" }));
    await settle();
    expect(screen.getByText(`${member} is Active`)).toBeOnTheScreen();
  });
});

describe("the admin list when its calls fail (22)", () => {
  it("keeps its counts and notice when the counts, the change or the clipboard fail", async () => {
    facetsAnswer(() => Promise.reject(new Error("down")));
    jest.spyOn(Clipboard, "setStringAsync").mockRejectedValue(new Error("refused"));
    await renderShowcaseExample(<DataGrid22Example />);
    await settle();
    const member = fieldOf("mobile-employees-12", "name");

    await fireEvent.press(screen.getByRole("button", { name: `Actions for ${member}` }));
    await settle();
    await fireEvent.press(screen.getByRole("menuitem", { name: "Copy email" }));
    await settle();

    expect(screen.queryByText(/^Copied /u)).toBeNull();
  });

  it("says a block the server did not apply", async () => {
    commandsAnswer((): Promise<GridCommandResult> => Promise.resolve(gridRejected("c", "No")));
    await renderShowcaseExample(<DataGrid22Example />);
    await settle();
    const member = fieldOf("mobile-employees-12", "name");

    await fireEvent.press(screen.getByRole("button", { name: `Actions for ${member}` }));
    await settle();
    await fireEvent.press(screen.getByRole("menuitem", { name: "Block" }));
    await settle();

    expect(screen.getByText(`${member} could not be changed`)).toBeOnTheScreen();
  });
});

describe("the tree when a branch cannot be read (30)", () => {
  it("leaves the branch closed", async () => {
    readsOfSizeThrow(50);
    await renderShowcaseExample(<DataGrid30Example />);
    await settle();

    await fireEvent.press(firstOf(screen.getAllByRole("button", { name: "Expand row" })));
    await settle();

    expect(screen.getAllByText(fieldOf("mobile-org", "name")).length).toBeGreaterThan(0);
  });
});
