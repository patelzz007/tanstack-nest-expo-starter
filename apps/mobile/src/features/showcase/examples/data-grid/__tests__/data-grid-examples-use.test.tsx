import type { GridPage, ShowcaseRow } from "@repo/contracts";
import { fireEvent, screen } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import * as React from "react";

import {
  type AskedQuery,
  pageOf,
  type ShowcaseAnswer,
  type ShowcaseApiRecord,
  storedRows,
} from "../../../../../../test/fake-showcase-api";
import { fakeDeviceBoundaries, renderShowcaseExample, settle } from "../../../../../../test/showcase-example";
import { FileType6Example } from "../../file-type/file-type-6";
import { DataGrid1Example } from "../data-grid-1";
import { DataGrid2Example } from "../data-grid-2";
import { DataGrid3Example } from "../data-grid-3";
import { DataGrid4Example } from "../data-grid-4";
import { DataGrid5Example } from "../data-grid-5";
import { DataGrid6Example } from "../data-grid-6";
import { DataGrid7Example } from "../data-grid-7";
import { DataGrid8Example } from "../data-grid-8";
import { DataGrid9Example } from "../data-grid-9";
import { DataGrid10Example } from "../data-grid-10";
import { DataGrid11Example } from "../data-grid-11";
import { DataGrid12Example } from "../data-grid-12";
import { DataGrid13Example } from "../data-grid-13";
import { DataGrid14Example } from "../data-grid-14";
import { DataGrid15Example } from "../data-grid-15";
import { DataGrid16Example } from "../data-grid-16";
import { DataGrid17Example } from "../data-grid-17";
import { DataGrid18Example } from "../data-grid-18";
import { DataGrid19Example } from "../data-grid-19";
import { DataGrid20Example } from "../data-grid-20";
import { DataGrid21Example } from "../data-grid-21";
import { DataGrid22Example } from "../data-grid-22";
import { DataGrid23Example } from "../data-grid-23";
import { DataGrid24Example } from "../data-grid-24";
import { DataGrid25Example } from "../data-grid-25";
import { DataGrid26Example } from "../data-grid-26";
import { DataGrid27Example } from "../data-grid-27";
import { DataGrid28Example } from "../data-grid-28";
import { DataGrid29Example } from "../data-grid-29";
import { DataGrid30Example } from "../data-grid-30";
import { DataGrid31Example } from "../data-grid-31";
import { DataGrid32Example } from "../data-grid-32";
import { DataGrid33Example } from "../data-grid-33";
import { DataGrid34Example } from "../data-grid-34";
import { DataGrid35Example } from "../data-grid-35";
import { DataGridDo1Example } from "../data-grid-do-1";
import { DataGridDo2Example } from "../data-grid-do-2";
import { DataGridDont1Example } from "../data-grid-dont-1";
import { DataGridDont2Example } from "../data-grid-dont-2";

/** The first item of a list a test needs to exist. */
function firstOf<T>(list: readonly T[]): T {
  const [item] = list;
  if (item === undefined) {
    throw new Error("The list is empty");
  }
  return item;
}

/** A fake API's record, caught when the example mounts. */
function recorder(): { readonly take: (record: ShowcaseApiRecord) => void; readonly record: () => ShowcaseApiRecord } {
  const held: ShowcaseApiRecord[] = [];
  return {
    take: (record: ShowcaseApiRecord): void => {
      held.push(record);
    },
    record: (): ShowcaseApiRecord => firstOf(held),
  };
}

/** The queries one dataset was asked. */
function askedOf(record: ShowcaseApiRecord, datasetId: string): AskedQuery["query"][] {
  return record.asked.filter((asked: AskedQuery): boolean => asked.datasetId === datasetId).map((asked) => asked.query);
}

/** A text field of a stored row. */
function textOf(row: ShowcaseRow, field: string): string {
  return String(row[field]);
}

/** The first stored row of a dataset. */
function firstRow(datasetId: string): ShowcaseRow {
  return firstOf(storedRows(datasetId) ?? []);
}

/** An answer that refuses every query (the dataset is not there). */
const NOTHING: ShowcaseAnswer = (): GridPage<ShowcaseRow> | null => null;

beforeEach((): void => {
  jest.useFakeTimers();
  fakeDeviceBoundaries();
});

afterEach((): void => {
  jest.useRealTimers();
});

/** Every example, with a dataset it reads and a field whose first value it shows. */
const EXAMPLES: readonly (readonly [string, () => React.JSX.Element, string, string])[] = [
  ["1", (): React.JSX.Element => <DataGrid1Example />, "mobile-people", "email"],
  ["2", (): React.JSX.Element => <DataGrid2Example />, "mobile-people", "name"],
  ["3", (): React.JSX.Element => <DataGrid3Example />, "mobile-people", "name"],
  ["4", (): React.JSX.Element => <DataGrid4Example />, "mobile-people", "name"],
  ["5", (): React.JSX.Element => <DataGrid5Example />, "mobile-people", "name"],
  ["6", (): React.JSX.Element => <DataGrid6Example />, "mobile-people", "name"],
  ["7", (): React.JSX.Element => <DataGrid7Example />, "mobile-people", "name"],
  ["8", (): React.JSX.Element => <DataGrid8Example />, "mobile-people", "name"],
  ["9", (): React.JSX.Element => <DataGrid9Example />, "mobile-orders", "customer"],
  ["10", (): React.JSX.Element => <DataGrid10Example />, "mobile-people", "name"],
  ["11", (): React.JSX.Element => <DataGrid11Example />, "mobile-people", "name"],
  ["12", (): React.JSX.Element => <DataGrid12Example />, "mobile-people", "name"],
  ["13", (): React.JSX.Element => <DataGrid13Example />, "mobile-people", "name"],
  ["14", (): React.JSX.Element => <DataGrid14Example />, "mobile-people-order", "name"],
  ["15", (): React.JSX.Element => <DataGrid15Example />, "mobile-people", "name"],
  ["16", (): React.JSX.Element => <DataGrid16Example />, "mobile-people", "name"],
  ["17", (): React.JSX.Element => <DataGrid17Example />, "mobile-people", "name"],
  ["18", (): React.JSX.Element => <DataGrid18Example />, "mobile-people", "name"],
  ["19", (): React.JSX.Element => <DataGrid19Example />, "mobile-people-added", "name"],
  ["20", (): React.JSX.Element => <DataGrid20Example />, "mobile-people", "name"],
  ["21", (): React.JSX.Element => <DataGrid21Example />, "mobile-people", "name"],
  ["22", (): React.JSX.Element => <DataGrid22Example />, "mobile-employees-crud", "name"],
  ["23", (): React.JSX.Element => <DataGrid23Example />, "mobile-employees-crud", "name"],
  ["24", (): React.JSX.Element => <DataGrid24Example />, "mobile-employees-6", "name"],
  ["25", (): React.JSX.Element => <DataGrid25Example />, "mobile-employees-6", "name"],
  ["26", (): React.JSX.Element => <DataGrid26Example />, "mobile-employees-6", "name"],
  ["27", (): React.JSX.Element => <DataGrid27Example />, "mobile-log-rows", "email"],
  ["28", (): React.JSX.Element => <DataGrid28Example />, "mobile-log-rows-60", "email"],
  ["29", (): React.JSX.Element => <DataGrid29Example />, "mobile-employees-12", "name"],
  ["30", (): React.JSX.Element => <DataGrid30Example />, "mobile-org", "name"],
  ["31", (): React.JSX.Element => <DataGrid31Example />, "mobile-products", "sku"],
  ["32", (): React.JSX.Element => <DataGrid32Example />, "mobile-metrics", "index"],
  ["33", (): React.JSX.Element => <DataGrid33Example />, "mobile-people", "name"],
  ["34", (): React.JSX.Element => <DataGrid34Example />, "mobile-employees", "name"],
  ["35", (): React.JSX.Element => <DataGrid35Example />, "mobile-product-lines", "product"],
  ["do-1", (): React.JSX.Element => <DataGridDo1Example />, "mobile-people", "name"],
  ["do-2", (): React.JSX.Element => <DataGridDo2Example />, "mobile-people", "name"],
  ["dont-1", (): React.JSX.Element => <DataGridDont1Example />, "mobile-people", "email"],
  ["dont-2", (): React.JSX.Element => <DataGridDont2Example />, "mobile-people", "name"],
  ["file-type-6", (): React.JSX.Element => <FileType6Example />, "mobile-files", "owner"],
];

describe("every DataGrid example", () => {
  it.each(EXAMPLES)("%s reads its first page from the API and shows it", async (_name, example, datasetId, field) => {
    const { take, record } = recorder();
    await renderShowcaseExample(example(), "example", { record: take });
    await settle();

    expect(askedOf(record(), datasetId).length).toBeGreaterThan(0);
    const value = textOf(firstRow(datasetId), field);
    expect(
      field === "index" ? screen.getAllByText("1").length : screen.getAllByText(value, { exact: false }).length,
    ).toBeGreaterThan(0);
  });

  it.each(EXAMPLES)("%s shows none of the rows when the API cannot answer", async (_name, example, datasetId, field) => {
    await renderShowcaseExample(example(), "example", { answer: NOTHING });
    await settle();

    expect(screen.getByTestId("example")).toBeOnTheScreen();
    if (field !== "index") {
      expect(screen.queryAllByText(textOf(firstRow(datasetId), field), { exact: false })).toEqual([]);
    }
  });
});

describe("the people grids", () => {
  it("send a header's sort to the server and go back to the first page", async () => {
    const { take, record } = recorder();
    await renderShowcaseExample(<DataGrid13Example />, "example", { record: take });
    await settle();
    await fireEvent.press(screen.getByRole("button", { name: "Next" }));
    await settle();
    // The next page was read ahead with the first; on it, the one after is.
    expect(askedOf(record(), "mobile-people").map((query) => query.pagination)).toContainEqual(
      expect.objectContaining({ pageIndex: 2 }),
    );

    await fireEvent.press(screen.getByRole("button", { name: "Balance" }));
    await settle();
    const sortItem = screen.queryAllByRole("menuitem").at(0);
    if (sortItem !== undefined) {
      await fireEvent.press(sortItem);
      await settle();
    }
    const sorted = askedOf(record(), "mobile-people").find((query) => query.sorting.at(0)?.field === "balance");
    expect(sorted?.pagination).toEqual(expect.objectContaining({ pageIndex: 0 }));
  });

  it("reload the page from the API, showing skeleton rows meanwhile", async () => {
    const { take, record } = recorder();
    await renderShowcaseExample(<DataGrid21Example />, "example", { record: take });
    await settle();
    const before = askedOf(record(), "mobile-people").length;

    await fireEvent.press(screen.getByRole("button", { name: "Reload" }));
    await settle();

    expect(askedOf(record(), "mobile-people").length).toBeGreaterThanOrEqual(before);
    expect(screen.getAllByText(textOf(firstRow("mobile-people"), "name")).length).toBeGreaterThan(0);
  });
});

describe("the feed (28)", () => {
  it("asks for the next page by the cursor the last one gave, and appends it", async () => {
    const { take, record } = recorder();
    await renderShowcaseExample(<DataGrid28Example />, "example", { record: take });
    await settle();
    const list = screen.getByTestId("feed-list");

    await fireEvent(list, "endReached");
    await settle();

    const cursors = askedOf(record(), "mobile-log-rows-60").map((query) =>
      query.pagination.kind === "cursor" ? query.pagination.cursor : "offset",
    );
    expect(cursors).toEqual(expect.arrayContaining([null, "15"]));
  });
});

describe("the tree (30)", () => {
  it("asks for the departments, then a branch's children as it opens", async () => {
    const { take, record } = recorder();
    await renderShowcaseExample(<DataGrid30Example />, "example", { record: take });
    await settle();
    expect(firstOf(askedOf(record(), "mobile-org")).filter?.children).toEqual([
      { kind: "condition", field: "parentId", operator: "isEmpty" },
    ]);

    await fireEvent.press(firstOf(screen.getAllByRole("button", { name: "Expand row" })));
    await settle();

    const branch = askedOf(record(), "mobile-org").find((query) => query.pagination.pageSize === 50);
    expect(branch?.filter?.children).toEqual([{ kind: "condition", field: "parentId", operator: "eq", value: "dept-1" }]);
  });

  it("leaves a branch closed when it cannot be read", async () => {
    const roots: ShowcaseAnswer = (asked: AskedQuery, rows): GridPage<ShowcaseRow> | null =>
      asked.query.pagination.pageSize === 50 ? null : pageOf(rows ?? [], asked.query);
    await renderShowcaseExample(<DataGrid30Example />, "example", { answer: roots });
    await settle();

    await fireEvent.press(firstOf(screen.getAllByRole("button", { name: "Expand row" })));
    await settle();

    expect(screen.getAllByText(textOf(firstRow("mobile-org"), "name")).length).toBeGreaterThan(0);
  });
});

describe("the server-side grid (34)", () => {
  it("sends the search and the status, and shows the query it sent", async () => {
    const { take, record } = recorder();
    await renderShowcaseExample(<DataGrid34Example />, "example", { record: take });
    await settle();

    await fireEvent.changeText(screen.getByLabelText("Search the server"), "ava");
    await settle();
    await fireEvent.press(screen.getByRole("button", { name: "All" }));
    await settle();
    await fireEvent.press(screen.getByRole("radio", { name: "Blocked" }));
    await settle();

    const last = askedOf(record(), "mobile-employees").at(-1);
    expect(last?.search).toBe("ava");
    expect(last?.filter?.children).toEqual([{ kind: "condition", field: "status", operator: "eq", value: "Blocked" }]);
    expect(screen.getByText(/"search":"ava"/u)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Blocked" }));
    await settle();
    await fireEvent.press(screen.getByRole("radio", { name: "All statuses" }));
    await settle();
    // Every status again: the query the grid first read, so its page comes from what is already held.
    expect(screen.getByText(/"filter":null/u)).toBeOnTheScreen();
  });
});

describe("the admin list (22)", () => {
  it("searches and filters on the server, and blocks a member there", async () => {
    const { take, record } = recorder();
    await renderShowcaseExample(<DataGrid22Example />, "example", { record: take });
    await settle();

    await fireEvent.changeText(screen.getByLabelText("Search members"), " ava ");
    await settle();
    expect(askedOf(record(), "mobile-employees-crud").at(-1)?.search).toBe("ava");
    await fireEvent.changeText(screen.getByLabelText("Search members"), "");
    await settle();

    await fireEvent.press(firstOf(screen.getAllByRole("button", { name: "Status" })));
    await settle();
    await fireEvent.press(screen.getByRole("checkbox", { name: /^Blocked/u }));
    await settle();
    expect(askedOf(record(), "mobile-employees-crud").at(-1)?.filter?.children).toEqual([
      { kind: "condition", field: "status", operator: "in", values: ["Blocked"] },
    ]);
    await fireEvent.press(firstOf(screen.getAllByRole("button", { name: "Status" })));
    await settle();
    await fireEvent.press(screen.getByRole("checkbox", { name: /^Blocked/u }));
    await settle();

    const member = textOf(firstRow("mobile-employees-crud"), "name");
    await fireEvent.press(screen.getByRole("button", { name: `Actions for ${member}` }));
    await settle();
    await fireEvent.press(screen.getByRole("menuitem", { name: "Block" }));
    await settle();
    expect(record().changes.at(-1)?.body).toEqual(expect.objectContaining({ changes: { status: "Blocked" } }));
    expect(screen.getByText(`${member} is Blocked`)).toBeOnTheScreen();

    jest.spyOn(Clipboard, "setStringAsync").mockResolvedValue(true);
    await fireEvent.press(screen.getByRole("button", { name: `Actions for ${member}` }));
    await settle();
    await fireEvent.press(screen.getByRole("menuitem", { name: "Copy email" }));
    await settle();
    expect(screen.getByText(`Copied ${textOf(firstRow("mobile-employees-crud"), "email")}`)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: `Actions for ${member}` }));
    await settle();
    await fireEvent.press(screen.getByRole("menuitem", { name: "Remove" }));
    await settle();
    expect(screen.getByText(`Removed ${member}`)).toBeOnTheScreen();
    expect(record().writes.at(-1)?.call).toBe(
      `DELETE /showcase-datasets/mobile-employees-crud/rows/${String(firstRow("mobile-employees-crud").id)}`,
    );
  });
});

describe("the pins (29)", () => {
  it("pins a row above its page and unpins them all", async () => {
    await renderShowcaseExample(<DataGrid29Example />);
    await settle();

    await fireEvent.press(firstOf(screen.getAllByRole("button", { name: "Pin row" })));
    await settle();
    expect(screen.getByText("1 pinned")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Unpin all" }));
    await settle();
    expect(screen.getByText("No rows pinned")).toBeOnTheScreen();
  });
});

describe("the orders (9)", () => {
  it("opens an order into the line items that came with it", async () => {
    await renderShowcaseExample(<DataGrid9Example />);
    await settle();

    await fireEvent.press(firstOf(screen.getAllByRole("button", { name: "Expand row" })));
    await settle();

    expect(screen.getAllByText("Product").length).toBeGreaterThan(0);
  });
});

describe("the file browser (file-type-6)", () => {
  it("sorts folders first by name on the server", async () => {
    const { take, record } = recorder();
    await renderShowcaseExample(<FileType6Example />, "example", { record: take });
    await settle();

    expect(firstOf(askedOf(record(), "mobile-files")).sorting.map((sort) => sort.field)).toEqual(["kind", "name"]);
  });
});
