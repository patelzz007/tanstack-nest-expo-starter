import { DataTable, type DataTableColumnDef, type DataTableFeature } from "@repo/ui/components/data-table";
import { columnSizing } from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing";
import { columnPinningFeature, columnVisibilityFeature, type ColumnSizingState } from "@tanstack/react-table";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { ServedDataTable } from "../../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../../test/server-render";

interface Person {
  readonly id: string;
  readonly name: string;
  readonly city: string;
  readonly age: number;
}

const people: readonly Person[] = [
  { id: "1", name: "Christopher", city: "Lagos", age: 30 },
  { id: "2", name: "Al", city: "Oslo", age: 7 },
];

const columns: readonly DataTableColumnDef<Person>[] = [
  { accessorKey: "name", header: "Name" },
  {
    id: "place",
    header: "Place",
    columns: [
      { accessorKey: "city", header: "City", size: 100 },
      { accessorKey: "age", header: "Age", size: 300, minSize: 80, maxSize: 600 },
    ],
  },
  { id: "note", header: "Note", enableResizing: false, cell: () => "—" },
];

const idOf = (person: Person): string => person.id;

/** A pinning feature with no parts, so an end-pinned column can be resized. */
const pinning: DataTableFeature = {
  id: "columnPinning",
  requires: [],
  tableFeatures: { columnPinningFeature, columnVisibilityFeature },
};

/** The handle of a column. */
function handle(name: string): HTMLElement {
  return screen.getByRole("separator", { name: `Resize ${name}` });
}

/** The announcer's text. */
function announced(container: HTMLElement): string {
  return container.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

/** Renders the people with column sizing. */
function renderPeople(
  props: {
    readonly onColumnSizingChange?: (next: ColumnSizingState) => void;
    readonly features?: readonly DataTableFeature[];
    readonly initialState?: React.ComponentProps<typeof DataTable<Person>>["initialState"];
  } = {},
): ReturnType<typeof render> {
  return render(
    <ServedDataTable
      rows={people}
      columns={columns}
      getRowId={idOf}
      aria-label="People"
      features={props.features ?? [columnSizing()]}
      {...(props.onColumnSizingChange === undefined ? {} : { onColumnSizingChange: props.onColumnSizingChange })}
      {...(props.initialState === undefined ? {} : { initialState: props.initialState })}
    />,
  );
}

/** Drags a handle by `dx` pixels with the primary button. */
async function drag(user: ReturnType<typeof userEvent.setup>, target: HTMLElement, dx: number): Promise<void> {
  await user.pointer([
    { keys: "[MouseLeft>]", target, coords: { clientX: 200 } },
    { target, coords: { clientX: 200 + dx / 2 } },
    { target, coords: { clientX: 200 + dx } },
    { keys: "[/MouseLeft]", target },
  ]);
}

/** Makes every measuring box as wide as 10 pixels per character of its text. */
function measureByText(): void {
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function scrollWidth(this: HTMLElement): number {
    return this.dataset.slot === "data-table-measure" ? (this.textContent?.length ?? 0) * 10 : 0;
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("DataTable column sizing", () => {
  it("gives each resizable header a labelled separator whose value is its width and bounds", () => {
    renderPeople();
    const name = handle("Name");
    expect(name).toHaveAttribute("aria-orientation", "vertical");
    expect(name).toHaveAttribute("aria-valuenow", "150");
    expect(name).toHaveAttribute("aria-valuemin", "60");
    expect(name).toHaveAttribute("aria-valuemax", "1000");
    expect(name).toHaveAttribute("aria-valuetext", "150 pixels");
    expect(name).toHaveAttribute("tabindex", "0");
    expect(handle("Age")).toHaveAttribute("aria-valuemin", "80");
    expect(handle("Place")).toHaveAttribute("aria-valuenow", "400");
    expect(screen.queryByRole("separator", { name: "Resize Note" })).toBeNull();
    // The header is named by its column alone; the separator keeps its own name.
    expect(screen.getByRole("columnheader", { name: "Name" })).toHaveStyle({ width: "150px" });
  });

  it("follows a pointer drag and commits each width as a user change", async () => {
    const user = userEvent.setup();
    const onColumnSizingChange = vi.fn();
    renderPeople({ onColumnSizingChange });
    await user.pointer([{ keys: "[MouseLeft>]", target: handle("Name"), coords: { clientX: 100 } }]);
    expect(handle("Name")).toHaveAttribute("data-resizing", "true");
    await user.pointer([{ target: handle("Name"), coords: { clientX: 140 } }, { keys: "[/MouseLeft]" }]);
    expect(handle("Name")).not.toHaveAttribute("data-resizing");
    expect(handle("Name")).toHaveAttribute("aria-valuenow", "190");
    expect(onColumnSizingChange).toHaveBeenLastCalledWith({ name: 190 }, { slice: "columnSizing", source: "user" });
    await drag(user, handle("Name"), -500);
    expect(handle("Name")).toHaveAttribute("aria-valuenow", "60");
  });

  it("shows a guide down the visible rows and the width beside the edge while a drag lasts, with the resize cursor", () => {
    const { container } = renderPeople();
    const viewport = container.querySelector<HTMLElement>('[data-slot="data-table-viewport"]');
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function clientHeight(this: HTMLElement): number {
      return this === viewport ? 300 : 0;
    });
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function rect(this: HTMLElement): DOMRect {
      return new DOMRect(0, this === viewport ? 40 : 60, 0, 0);
    });
    const name = handle("Name");
    expect(name.querySelector('[data-slot="data-table-resize-readout"]')).toBeNull();
    fireEvent.pointerDown(name, { button: 0, clientX: 100 });
    expect(document.body.style.cursor).toBe("col-resize");
    // The viewport's visible bottom (40 + 300) less the handle's top (60).
    expect(name.querySelector('[data-slot="data-table-resize-guide"]')).toHaveStyle({ height: "280px" });
    fireEvent.pointerMove(document, { clientX: 134 });
    const readout = name.querySelector('[data-slot="data-table-resize-readout"]');
    expect(readout).toHaveTextContent("184 px");
    expect(readout).toHaveAttribute("aria-hidden", "true");
    expect(readout).toHaveClass("end-0");
    fireEvent.pointerUp(document);
    expect(document.body.style.cursor).toBe("");
    expect(name.querySelector('[data-slot="data-table-resize-guide"]')).toBeNull();
  });

  it("reaches no further than the handle when it is outside a viewport", () => {
    const { container } = renderPeople();
    container.querySelector('[data-slot="data-table-viewport"]')?.removeAttribute("data-slot");
    fireEvent.pointerDown(handle("Name"), { button: 0, clientX: 100 });
    expect(handle("Name").querySelector('[data-slot="data-table-resize-guide"]')).toHaveStyle({ height: "0px" });
    fireEvent.pointerUp(document);
  });

  it("draws its line on the column's edge, shown on header hover with a fine pointer and always on touch", () => {
    renderPeople({ features: [columnSizing(), pinning], initialState: { columnPinning: { start: [], end: ["name"] } } });
    expect(handle("City")).toHaveClass(
      "w-3",
      "end-0",
      "after:end-0",
      "pointer-fine:after:opacity-0",
      "[thead:hover_&]:after:opacity-100",
    );
    expect(handle("Name")).toHaveClass("start-0", "after:start-0");
    expect(handle("City").className).toContain("forced-colors:after:bg-[CanvasText]");
  });

  it("scales a group's columns together and stops at the first column's bound", async () => {
    const user = userEvent.setup();
    renderPeople();
    await drag(user, handle("Place"), 40);
    expect(handle("City")).toHaveAttribute("aria-valuenow", "110");
    expect(handle("Age")).toHaveAttribute("aria-valuenow", "330");
    await drag(user, handle("Place"), 2000);
    expect(handle("Age")).toHaveAttribute("aria-valuenow", "600");
    expect(handle("City")).toHaveAttribute("aria-valuenow", "200");
  });

  it("grows a column when dragged toward its inline end in a right-to-left page", async () => {
    const user = userEvent.setup();
    render(
      <div dir="rtl">
        <ServedDataTable rows={people} columns={columns} getRowId={idOf} aria-label="People" features={[columnSizing()]} />
      </div>,
    );
    await drag(user, handle("Name"), -40);
    expect(handle("Name")).toHaveAttribute("aria-valuenow", "190");
    handle("Name").focus();
    await user.keyboard("{ArrowLeft}");
    expect(handle("Name")).toHaveAttribute("aria-valuenow", "200");
  });

  it("takes a fixed direction from its options", async () => {
    const user = userEvent.setup();
    renderPeople({ features: [columnSizing({ direction: "rtl" })] });
    await drag(user, handle("Name"), 40);
    expect(handle("Name")).toHaveAttribute("aria-valuenow", "110");
  });

  it("puts an end-pinned column's handle on its inline start and mirrors it", async () => {
    const user = userEvent.setup();
    renderPeople({ features: [columnSizing(), pinning], initialState: { columnPinning: { start: [], end: ["name"] } } });
    expect(handle("Name")).toHaveClass("start-0");
    expect(handle("City")).toHaveClass("end-0");
    await drag(user, handle("Name"), -40);
    expect(handle("Name")).toHaveAttribute("aria-valuenow", "190");
  });

  it("resizes from the keyboard: arrows by a step, Shift by a larger one, Home and End to the bounds", async () => {
    const user = userEvent.setup();
    renderPeople({ features: [columnSizing({ step: 5, largeStep: 25 })] });
    await user.tab();
    // The group row comes first, so its handle is the first stop.
    expect(handle("Place")).toHaveFocus();
    handle("Name").focus();
    await user.keyboard("{ArrowRight}");
    expect(handle("Name")).toHaveAttribute("aria-valuenow", "155");
    await user.keyboard("{Shift>}{ArrowRight}{/Shift}");
    expect(handle("Name")).toHaveAttribute("aria-valuenow", "180");
    await user.keyboard("{ArrowLeft}");
    expect(handle("Name")).toHaveAttribute("aria-valuenow", "175");
    await user.keyboard("{Home}");
    expect(handle("Name")).toHaveAttribute("aria-valuenow", "60");
    await user.keyboard("{End}");
    expect(handle("Name")).toHaveAttribute("aria-valuenow", "1000");
    await user.keyboard("a");
    expect(handle("Name")).toHaveAttribute("aria-valuenow", "1000");
  });

  it("auto-sizes to the rendered content with Enter or a double-click, inside the column's bounds", async () => {
    measureByText();
    const user = userEvent.setup();
    renderPeople();
    handle("Name").focus();
    await user.keyboard("{Enter}");
    // "Christopher" is the widest cell: 11 characters, 2 pixels of slack, 2 of jsdom's own cell padding.
    expect(handle("Name")).toHaveAttribute("aria-valuenow", "114");
    await user.dblClick(handle("Age"));
    expect(handle("Age")).toHaveAttribute("aria-valuenow", "80");
    await user.dblClick(handle("Place"));
    expect(handle("City")).toHaveAttribute("aria-valuenow", "60");
  });

  it("ignores a button other than the primary one, and a key it has no use for", async () => {
    const user = userEvent.setup();
    const onColumnSizingChange = vi.fn();
    renderPeople({ onColumnSizingChange });
    await user.pointer([{ keys: "[MouseRight>]", target: handle("Name"), coords: { clientX: 100 } }]);
    expect(handle("Name")).not.toHaveAttribute("data-resizing");
    await user.pointer([{ keys: "[/MouseRight]", target: handle("Name") }]);
    expect(onColumnSizingChange).not.toHaveBeenCalled();
  });

  it("ends a drag when the window loses focus, when cancelled, and when the handle unmounts", () => {
    const onColumnSizingChange = vi.fn();
    const { unmount } = renderPeople({ onColumnSizingChange });
    fireEvent.pointerDown(handle("Name"), { button: 0, clientX: 100 });
    fireEvent.pointerDown(handle("Name"), { button: 0, clientX: 100 });
    act((): void => void window.dispatchEvent(new Event("blur")));
    expect(handle("Name")).not.toHaveAttribute("data-resizing");
    fireEvent.pointerMove(document, { clientX: 150 });
    expect(onColumnSizingChange).not.toHaveBeenCalled();
    fireEvent.pointerDown(handle("Name"), { button: 0, clientX: 100 });
    fireEvent.pointerCancel(document);
    expect(handle("Name")).not.toHaveAttribute("data-resizing");
    fireEvent.pointerDown(handle("Name"), { button: 0, clientX: 100 });
    unmount();
    fireEvent.pointerMove(document, { clientX: 150 });
    expect(onColumnSizingChange).not.toHaveBeenCalled();
  });

  it("fits, resets and resets every column from the header menu, under a heading with the width, announcing each", async () => {
    measureByText();
    const user = userEvent.setup();
    const { container } = renderPeople();
    const open = async (column: string): Promise<HTMLElement> => {
      await user.click(screen.getByRole("button", { name: `Options for ${column}` }));
      return screen.findByRole("menu");
    };
    let menu = await open("Name");
    expect(within(menu).getByText("Width: 150 px")).toBeInTheDocument();
    expect(within(menu).getByRole("menuitem", { name: "Reset width" })).toHaveAttribute("aria-disabled", "true");
    expect(within(menu).getByRole("menuitem", { name: "Reset all widths" })).toHaveAttribute("aria-disabled", "true");
    await user.click(within(menu).getByRole("menuitem", { name: "Fit to content" }));
    expect(handle("Name")).toHaveAttribute("aria-valuenow", "114");
    expect(announced(container)).toBe("Name is 114 pixels wide");
    menu = await open("Name");
    expect(within(menu).getByText("Width: 114 px")).toBeInTheDocument();
    await user.click(within(menu).getByRole("menuitem", { name: "Reset width" }));
    expect(handle("Name")).toHaveAttribute("aria-valuenow", "150");
    expect(announced(container)).toBe("Name is back to its default width, 150 pixels");
    menu = await open("City");
    await user.click(within(menu).getByRole("menuitem", { name: "Fit all columns" }));
    expect(announced(container)).toBe("3 columns fitted to their content");
    expect(handle("City")).toHaveAttribute("aria-valuenow", "60");
    menu = await open("Age");
    await user.click(within(menu).getByRole("menuitem", { name: "Reset all widths" }));
    expect(handle("City")).toHaveAttribute("aria-valuenow", "100");
    expect(handle("Name")).toHaveAttribute("aria-valuenow", "150");
    expect(announced(container)).toBe("Every column is back to its default width");
    expect(screen.queryByRole("button", { name: "Options for Note" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Options for Place" })).toBeNull();
  });

  it("sets an exact width in a field beside the header, previewed as it changes and kept with Apply", async () => {
    const user = userEvent.setup();
    const onColumnSizingChange = vi.fn();
    const { container } = renderPeople({ onColumnSizingChange });
    await user.click(screen.getByRole("button", { name: "Options for Age" }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Set width…" }));
    const dialog = await screen.findByRole("dialog", { name: "Width of Age" });
    expect(dialog).toHaveAccessibleDescription("Between 80 and 600 pixels");
    expect(handle("Age")).toHaveAttribute("data-resizing", "true");
    const field = within(dialog).getByRole("textbox", { name: "Width in pixels" });
    await waitFor(() => expect(field).toHaveFocus());
    expect(field).toHaveValue("300");
    await user.keyboard("{ArrowUp}");
    expect(handle("Age")).toHaveAttribute("aria-valuenow", "310");
    await user.keyboard("{Shift>}{ArrowUp}{/Shift}");
    expect(handle("Age")).toHaveAttribute("aria-valuenow", "360");
    await user.click(within(dialog).getByRole("button", { name: "Decrease" }));
    expect(handle("Age")).toHaveAttribute("aria-valuenow", "350");
    await user.clear(field);
    await user.type(field, "420");
    expect(handle("Age")).toHaveAttribute("aria-valuenow", "420");
    await user.click(within(dialog).getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(handle("Age")).toHaveAttribute("aria-valuenow", "420");
    expect(announced(container)).toBe("Age is 420 pixels wide");
    expect(onColumnSizingChange).toHaveBeenLastCalledWith({ age: 420 }, { slice: "columnSizing", source: "user" });
    expect(screen.getByRole("button", { name: "Options for Age" })).toHaveFocus();
    expect(handle("Age")).not.toHaveAttribute("data-resizing");
  });

  it("passes axe with the field open, keeps a typed width inside the column's bounds, and Enter keeps it", async () => {
    const user = userEvent.setup();
    renderPeople();
    await user.click(screen.getByRole("button", { name: "Options for Age" }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Set width…" }));
    const dialog = await screen.findByRole("dialog");
    expect(await accessibilityViolations(document.body)).toEqual([]);
    const field = within(dialog).getByRole("textbox", { name: "Width in pixels" });
    await user.clear(field);
    await user.type(field, "9000");
    expect(handle("Age")).toHaveAttribute("aria-valuenow", "600");
    await user.keyboard("{Enter}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(handle("Age")).toHaveAttribute("aria-valuenow", "600");
  });

  it("opens an end-pinned column's field from its inline start, and keeps the width when its menu button is gone", async () => {
    const user = userEvent.setup();
    renderPeople({ features: [columnSizing(), pinning], initialState: { columnPinning: { start: [], end: ["name"] } } });
    const button = screen.getByRole("button", { name: "Options for Name" });
    await user.click(button);
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Set width…" }));
    const dialog = await screen.findByRole("dialog", { name: "Width of Name" });
    // The dialog moves the focus to its field once it is open; a key pressed before that goes nowhere.
    await waitFor(() => expect(within(dialog).getByRole("textbox", { name: "Width in pixels" })).toHaveFocus());
    await user.keyboard("{ArrowUp}");
    button.removeAttribute("data-slot");
    await user.click(within(dialog).getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(handle("Name")).toHaveAttribute("aria-valuenow", "160");
  });

  it("puts the column back as it was on Cancel, on Escape, and when the field is left empty", async () => {
    const user = userEvent.setup();
    const { container } = renderPeople({ initialState: { columnSizing: { name: 210 } } });
    const openField = async (column: string): Promise<HTMLElement> => {
      await user.click(screen.getByRole("button", { name: `Options for ${column}` }));
      await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Set width…" }));
      return within(await screen.findByRole("dialog")).getByRole("textbox", { name: "Width in pixels" });
    };
    let field = await openField("Name");
    await user.clear(field);
    await user.type(field, "400");
    expect(handle("Name")).toHaveAttribute("aria-valuenow", "400");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(handle("Name")).toHaveAttribute("aria-valuenow", "210");
    field = await openField("City");
    await user.clear(field);
    await user.type(field, "250");
    expect(handle("City")).toHaveAttribute("aria-valuenow", "250");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(handle("City")).toHaveAttribute("aria-valuenow", "100");
    field = await openField("City");
    await user.clear(field);
    await user.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(handle("City")).toHaveAttribute("aria-valuenow", "100");
    expect(announced(container)).toBe("");
  });

  it("does nothing from the menu when the table cannot be found", async () => {
    const user = userEvent.setup();
    const { container } = renderPeople();
    await user.click(screen.getByRole("button", { name: "Options for Name" }));
    for (const element of container.querySelectorAll('[data-slot="data-table-resize-handle"]')) element.removeAttribute("id");
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Fit to content" }));
    // The closing menu stays in the document, inert, until it has left; the next one is read after that.
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    await user.click(screen.getByRole("button", { name: "Options for Name" }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Fit all columns" }));
    expect(announced(container)).toBe("");
  });

  it("passes axe and renders on the server with the same markup", async () => {
    const { container } = renderPeople({ initialState: { columnSizing: { name: 210 } } });
    expect(await accessibilityViolations(container)).toEqual([]);
    const hydrated = await hydrateFromServer(
      <div dir="rtl">
        <ServedDataTable
          rows={people}
          columns={columns}
          getRowId={idOf}
          aria-label="People"
          features={[columnSizing()]}
          initialState={{ columnSizing: { name: 210 } }}
        />
      </div>,
    );
    expect(hydrated.html).toContain('aria-valuenow="210"');
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});
