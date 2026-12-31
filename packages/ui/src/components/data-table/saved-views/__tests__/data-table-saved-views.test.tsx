// @vitest-environment jsdom
// The saved-view picker: every command through the service, every refusal in words with its recovery, the default
// view applied once after mount, and no hydration mismatch.
import {
  createMemoryGridPreferencesStore,
  createMemoryGridWarnings,
  createSavedViewsService,
  type GridPreferencesStore,
  type SavedView,
  type SavedViewSnapshot,
  type SavedViewsService,
  savedViewsKey,
} from "@repo/ui-kit-logic";
import { DataTableSavedViews } from "@repo/ui/components/data-table/saved-views/data-table-saved-views";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";

const GRID = { gridId: "deals" };

/** What the table shows, sorted by one column. */
function snapshotSortedBy(columnId: string): SavedViewSnapshot {
  return {
    query: { sorting: [{ columnId, direction: "asc", nulls: null }], filters: [], globalSearch: "" },
    layout: { columns: { order: [], widths: {}, visibility: {}, pinning: { start: [], end: [] } }, density: null },
    grouping: [],
  };
}

const BY_TITLE = snapshotSortedBy("title");
const BY_DUE = snapshotSortedBy("due");

/** A service over `store`, with a ticking clock and ids v1, v2, … */
function serviceOver(store: GridPreferencesStore = createMemoryGridPreferencesStore()): SavedViewsService {
  let time = 0;
  let id = 0;
  return createSavedViewsService(
    {
      store,
      warnings: createMemoryGridWarnings(),
      clock: { now: (): number => (time += 1) },
      ids: { next: (): string => `v${(id += 1)}` },
    },
    GRID,
  );
}

/** A service that already holds views named `names`, all of the title sort; the first `defaultName` opens first. */
async function serviceWith(names: readonly string[], defaultName?: string): Promise<SavedViewsService> {
  const service = serviceOver();
  for (const name of names) {
    const result = await service.execute({ type: "create-saved-view", name, snapshot: BY_TITLE });
    if (result.ok && name === defaultName) await service.execute({ type: "set-default-saved-view", viewId: result.viewId });
  }
  return service;
}

/** A store whose writes fail until `heal` is called. */
function failingWrites(): { store: GridPreferencesStore; heal: () => void } {
  const base = createMemoryGridPreferencesStore();
  let broken = true;
  return {
    store: {
      ...base,
      set: (key: string, value: string): Promise<void> => (broken ? Promise.reject(new Error("quota")) : base.set(key, value)),
    },
    heal: (): void => {
      broken = false;
    },
  };
}

/** The picker over a service, as a table holds it: the snapshot is what the table shows; applying sets it. */
function Harness(props: {
  readonly service: SavedViewsService;
  readonly initial?: SavedViewSnapshot;
  readonly onApply?: (view: SavedView) => void;
  readonly activeViewId?: string | null;
  readonly applyDefault?: boolean;
}): React.JSX.Element {
  const [snapshot, setSnapshot] = React.useState(props.initial ?? BY_TITLE);
  return (
    <>
      <button type="button" onClick={(): void => setSnapshot(BY_DUE)}>
        sort by due
      </button>
      <DataTableSavedViews
        service={props.service}
        snapshot={snapshot}
        activeViewId={props.activeViewId}
        applyDefault={props.applyDefault}
        locale="en"
        onApply={(view: SavedView): void => {
          props.onApply?.(view);
          setSnapshot(view.snapshot);
        }}
      />
    </>
  );
}

/** Opens the picker from its trigger, whatever it says. */
async function openPicker(): Promise<HTMLElement> {
  await userEvent.click(screen.getByRole("button", { name: /^View/ }));
  return screen.findByRole("menu");
}

/** Picks an action from the picker. */
async function pick(name: string | RegExp): Promise<void> {
  const menu = await openPicker();
  await userEvent.click(within(menu).getByRole("menuitem", { name }));
}

/** Types a name into the open name dialog and saves. */
async function saveName(name: string): Promise<HTMLElement> {
  const dialog = await screen.findByRole("dialog");
  const field = within(dialog).getByLabelText("Name");
  await userEvent.clear(field);
  if (name.length > 0) await userEvent.type(field, name);
  await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  return dialog;
}

describe("DataTableSavedViews", () => {
  it("says there are no views yet, and saves what the table shows as a new view it then shows", async () => {
    const service = serviceOver();
    render(<Harness service={service} />);
    let menu = await openPicker();
    await waitFor(() => expect(within(menu).getByRole("menuitem", { name: "No saved views yet" })).toBeInTheDocument());
    await userEvent.click(within(menu).getByRole("menuitem", { name: "Save as a new view…" }));
    await saveName("  Pipeline ");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("status")).toHaveTextContent("Saved the view “Pipeline”");
    expect(screen.getByRole("button", { name: "View: Pipeline" })).toBeInTheDocument();
    await expect(service.list()).resolves.toMatchObject([{ name: "Pipeline" }]);
    menu = await openPicker();
    expect(within(menu).getByRole("menuitemradio", { name: "Pipeline" })).toHaveAttribute("aria-checked", "true");
  });

  it("lists the views by name, marks the one the table opens with, and shows one when it is picked", async () => {
    const onApply = vi.fn<(view: SavedView) => void>();
    const service = await serviceWith(["beta", "Alpha", "item 10", "item 9"], "beta");
    render(<Harness service={service} onApply={onApply} applyDefault={false} />);
    const menu = await openPicker();
    await waitFor(() => expect(within(menu).getAllByRole("menuitemradio")).toHaveLength(4));
    expect(
      within(menu)
        .getAllByRole("menuitemradio")
        .map((item) => item.textContent),
    ).toEqual(["Alpha", "beta, Opens first", "item 9", "item 10"]);
    await userEvent.click(within(menu).getByRole("menuitemradio", { name: "Alpha" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "View: Alpha" })).toBeInTheDocument());
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ name: "Alpha" }));
    expect(screen.getByRole("status")).toHaveTextContent("Showing the view “Alpha”");
  });

  it("applies the view the table opens with once, after mount, unless the table already shows one", async () => {
    const service = await serviceWith(["Mine", "Team"], "Team");
    const onApply = vi.fn<(view: SavedView) => void>();
    const { unmount } = render(<Harness service={service} onApply={onApply} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "View: Team" })).toBeInTheDocument());
    expect(onApply).toHaveBeenCalledTimes(1);
    unmount();
    const shown = vi.fn<(view: SavedView) => void>();
    render(<Harness service={service} onApply={shown} activeViewId="v1" />);
    await waitFor(() => expect(screen.getByRole("button", { name: "View: Mine" })).toBeInTheDocument());
    expect(shown).not.toHaveBeenCalled();
  });

  it("marks a changed view, saves the changes into it, and offers saving only while there are any", async () => {
    const service = await serviceWith(["Pipeline"]);
    render(<Harness service={service} activeViewId="v1" />);
    await waitFor(() => expect(screen.getByRole("button", { name: "View: Pipeline" })).toBeInTheDocument());
    let menu = await openPicker();
    expect(within(menu).getByRole("menuitem", { name: "Save changes to “Pipeline”" })).toHaveAttribute("aria-disabled", "true");
    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByRole("button", { name: "sort by due" }));
    expect(await screen.findByRole("button", { name: /^View: Pipeline,\s?Changed$/ })).toBeInTheDocument();
    await pick("Save changes to “Pipeline”");
    await waitFor(() => expect(screen.getByRole("button", { name: "View: Pipeline" })).toBeInTheDocument());
    await expect(service.get("v1")).resolves.toMatchObject({ snapshot: BY_DUE });
    menu = await openPicker();
    expect(within(menu).getByRole("menuitem", { name: "Save changes to “Pipeline”" })).toHaveAttribute("aria-disabled", "true");
  });

  it("renames the view, keeping the dialog open with the reason while the name is refused", async () => {
    const service = await serviceWith(["Pipeline", "Won"]);
    render(<Harness service={service} activeViewId="v1" />);
    await waitFor(() => expect(screen.getByRole("button", { name: "View: Pipeline" })).toBeInTheDocument());
    await pick("Rename “Pipeline”…");
    expect(within(await screen.findByRole("dialog")).getByLabelText("Name")).toHaveValue("Pipeline");
    let dialog = await saveName("");
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Give the view a name.");
    expect(within(dialog).getByLabelText("Name")).toHaveAttribute("aria-invalid", "true");
    dialog = await saveName("x".repeat(81));
    expect(await within(dialog).findByText("Use 80 characters or fewer.")).toBeInTheDocument();
    dialog = await saveName("won");
    expect(await within(dialog).findByText(/Another view already has this name/)).toBeInTheDocument();
    await saveName("Open deals");
    await waitFor(() => expect(screen.getByRole("button", { name: "View: Open deals" })).toBeInTheDocument());
  });

  it("duplicates the view under a name built in the reader's language, and shows the copy", async () => {
    const service = await serviceWith(["Pipeline"]);
    render(
      <DataTableSavedViews
        service={service}
        snapshot={BY_TITLE}
        activeViewId="v1"
        onApply={(): void => undefined}
        labels={{
          copyName: (name: string): string => `Copie de ${name}`,
          duplicate: (name: string): string => `Dupliquer ${name}`,
        }}
      />,
    );
    await waitFor(() => expect(screen.getByRole("button", { name: "View: Pipeline" })).toBeInTheDocument());
    await pick("Dupliquer Pipeline");
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Duplicate the view" })).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Name")).toHaveValue("Copie de Pipeline");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "View: Copie de Pipeline" })).toBeInTheDocument());
    await expect(service.list()).resolves.toHaveLength(2);
  });

  it("sets the view the table opens with, and stops", async () => {
    const service = await serviceWith(["Pipeline"]);
    render(<Harness service={service} activeViewId="v1" />);
    await waitFor(() => expect(screen.getByRole("button", { name: "View: Pipeline" })).toBeInTheDocument());
    await pick("Open the table with “Pipeline”");
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Open the table with “Pipeline”"));
    await expect(service.getDefault()).resolves.toMatchObject({ id: "v1" });
    await pick("Stop opening with “Pipeline”");
    await waitFor(async () => expect(await service.getDefault()).toBeNull());
  });

  it("deletes the view only after asking, and a cancel keeps it", async () => {
    const service = await serviceWith(["Pipeline"]);
    render(<Harness service={service} activeViewId="v1" />);
    await waitFor(() => expect(screen.getByRole("button", { name: "View: Pipeline" })).toBeInTheDocument());
    await pick("Delete “Pipeline”…");
    let confirm = await screen.findByRole("alertdialog");
    expect(within(confirm).getByRole("heading", { name: "Delete “Pipeline”?" })).toBeInTheDocument();
    await userEvent.click(within(confirm).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await expect(service.list()).resolves.toHaveLength(1);
    await pick("Delete “Pipeline”…");
    confirm = await screen.findByRole("alertdialog");
    await userEvent.click(within(confirm).getByRole("button", { name: "Delete view" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Views" })).toBeInTheDocument());
    expect(screen.getByRole("status")).toHaveTextContent("Deleted the view “Pipeline”");
    await expect(service.list()).resolves.toEqual([]);
  });

  it("says a store that cannot save, and saves when tried again", async () => {
    const { store, heal } = failingWrites();
    const service = serviceOver(store);
    render(<Harness service={service} />);
    await pick("Save as a new view…");
    const dialog = await saveName("Pipeline");
    expect(await within(dialog).findByText(/could not be saved on this device/)).toBeInTheDocument();
    heal();
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "View: Pipeline" })).toBeInTheDocument());
  });

  it("puts a failed menu command in a notice with try again, which runs it again, and dismiss", async () => {
    const base = createMemoryGridPreferencesStore();
    let broken = false;
    const store: GridPreferencesStore = {
      ...base,
      set: (key: string, value: string): Promise<void> => (broken ? Promise.reject(new Error("quota")) : base.set(key, value)),
    };
    const service = serviceOver(store);
    await service.execute({ type: "create-saved-view", name: "Pipeline", snapshot: BY_TITLE });
    broken = true;
    render(<Harness service={service} activeViewId="v1" />);
    await waitFor(() => expect(screen.getByRole("button", { name: "View: Pipeline" })).toBeInTheDocument());
    await pick("Open the table with “Pipeline”");
    expect(await screen.findByText(/could not be saved on this device/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/could not be saved on this device/)).toBeInTheDocument();
    broken = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.queryByText(/could not be saved on this device/)).not.toBeInTheDocument());
    await expect(service.getDefault()).resolves.toMatchObject({ id: "v1" });
    broken = true;
    await pick("Stop opening with “Pipeline”");
    expect(await screen.findByText(/could not be saved on this device/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText(/could not be saved on this device/)).not.toBeInTheDocument();
  });

  it("says views a newer app wrote cannot be changed, without offering to try again", async () => {
    const store = createMemoryGridPreferencesStore([[savedViewsKey(GRID), JSON.stringify({ version: 99 })]]);
    render(<Harness service={serviceOver(store)} />);
    await pick("Save as a new view…");
    const dialog = await saveName("Pipeline");
    expect(await within(dialog).findByText(/A newer version of the app saved these views/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("says when a menu command meets views a newer app wrote, with no try again", async () => {
    const service = await serviceWith(["Pipeline"]);
    const upgraded: SavedViewsService = {
      ...service,
      execute: (): ReturnType<SavedViewsService["execute"]> => Promise.resolve({ ok: false, error: "unsupported-version" }),
    };
    render(<Harness service={upgraded} activeViewId="v1" />);
    await waitFor(() => expect(screen.getByRole("button", { name: "View: Pipeline" })).toBeInTheDocument());
    await pick("Open the table with “Pipeline”");
    expect(await screen.findByText(/A newer version of the app saved these views/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("says when the limit is reached and when a view was deleted elsewhere", async () => {
    const service = await serviceWith(["Pipeline", "Won"]);
    const full: SavedViewsService = {
      ...service,
      execute: (command) =>
        command.type === "create-saved-view" ? Promise.resolve({ ok: false, error: "limit-reached" }) : service.execute(command),
    };
    render(<Harness service={full} applyDefault={false} />);
    await pick("Save as a new view…");
    const dialog = await saveName("Third");
    expect(await within(dialog).findByText(/You can keep up to 100 views/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await service.execute({ type: "delete-saved-view", viewId: "v2" });
    const menu = await openPicker();
    await userEvent.click(within(menu).getByRole("menuitemradio", { name: "Won" }));
    expect(await screen.findByText(/That view no longer exists/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("closes the name dialog on Escape, saving nothing", async () => {
    const service = serviceOver();
    render(<Harness service={service} />);
    await pick("Save as a new view…");
    await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await expect(service.list()).resolves.toEqual([]);
  });

  it("applies nothing when it unmounts before the views arrive", async () => {
    const service = await serviceWith(["Team"], "Team");
    const onApply = vi.fn<(view: SavedView) => void>();
    const { unmount } = render(<Harness service={service} onApply={onApply} />);
    unmount();
    await service.list();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onApply).not.toHaveBeenCalled();
  });

  it("still tells a changed table from its view when what the table shows is not a valid snapshot", async () => {
    const service = await serviceWith(["Pipeline"]);
    render(<Harness service={service} activeViewId="v1" initial={snapshotSortedBy("")} />);
    expect(await screen.findByRole("button", { name: /^View: Pipeline,\s?Changed$/ })).toBeInTheDocument();
  });

  it("has no accessibility violations, open or closed", async () => {
    const service = await serviceWith(["Pipeline"]);
    const { container } = render(<Harness service={service} activeViewId="v1" />);
    await waitFor(() => expect(screen.getByRole("button", { name: "View: Pipeline" })).toBeInTheDocument());
    expect(await accessibilityViolations(container)).toEqual([]);
    await pick("Rename “Pipeline”…");
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("renders the trigger on the server, and hydrates without a mismatch before reading the views", async () => {
    const service = await serviceWith(["Team"], "Team");
    const html = renderToString(<Harness service={service} />);
    expect(html).toContain("Views");
    expect(html).not.toContain("Team");
    const host = document.createElement("div");
    host.innerHTML = html;
    document.body.append(host);
    const errors = vi.spyOn(console, "error").mockImplementation((): void => undefined);
    await act(async () => {
      hydrateRoot(host, <Harness service={service} />);
    });
    await waitFor(() => expect(host).toHaveTextContent("View: Team"));
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    host.remove();
  });
});
