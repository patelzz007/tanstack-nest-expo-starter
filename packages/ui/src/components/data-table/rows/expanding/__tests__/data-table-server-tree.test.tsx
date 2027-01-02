import type { GridPage, GridTreeQuery } from "@repo/contracts";
import {
  gridErr,
  gridOk,
  type GridLoadError,
  type GridQueryPort,
  type GridQuerySnapshot,
  type GridResult,
} from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumnDef, globalSearch } from "@repo/ui/components/data-table";
import { expanding } from "@repo/ui/internal/data-grid/features/expanding/expanding";
import { keyboardNavigation } from "@repo/ui/internal/data-grid/features/keyboard-navigation/keyboard-navigation";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

/** A node of the tree the fake server holds. */
interface Section {
  readonly id: string;
  readonly parentId: string | null;
  readonly title: string;
}

const SECTIONS: readonly Section[] = [
  { id: "approach", parentId: null, title: "Approach" },
  { id: "design", parentId: "approach", title: "Design" },
  { id: "architecture", parentId: "approach", title: "Architecture" },
  { id: "api", parentId: "architecture", title: "API documentation" },
  { id: "pricing", parentId: null, title: "Pricing" },
  { id: "rates", parentId: "pricing", title: "Rates" },
  { id: "notes", parentId: null, title: "Notes" },
];

const columns: readonly DataTableColumnDef<Section>[] = [{ accessorKey: "title", header: "Section" }];

type Answer = GridResult<GridPage<Section>, GridLoadError>;

/** One read the fake server was asked for, which the test answers. */
interface TreeCall {
  readonly query: GridTreeQuery;
  readonly signal: AbortSignal | undefined;
  /** Answers with the level the query asks for, as the server would. */
  answer(): Promise<void>;
  fail(error?: GridLoadError): Promise<void>;
  reject(): Promise<void>;
}

/** The level of the tree a query asks for: the rows under its parent that the search keeps, each with its node. */
function levelOf(query: GridTreeQuery): GridPage<Section> {
  const words = query.search.toLowerCase();
  const matches = (section: Section): boolean => words === "" || section.title.toLowerCase().includes(words);
  const kept = (section: Section): boolean =>
    matches(section) || SECTIONS.some((child) => child.parentId === section.id && kept(child));
  const rows = SECTIONS.filter((section) => section.parentId === (query.parentId ?? null) && kept(section));
  // The deepest level answers as a page of no tree, as a port over plain rows would: its rows cannot open.
  if (query.parentId === "architecture") return { rows, total: rows.length, nextCursor: null };
  return {
    rows,
    total: rows.length,
    nextCursor: null,
    tree: rows.map((row) => ({
      childCount: SECTIONS.filter((child) => child.parentId === row.id && kept(child)).length,
      matched: matches(row),
    })),
  };
}

/** A port over the fake tree whose reads wait until the test answers them; `held` is what its cache holds. */
function treePort(held: (query: GridTreeQuery) => GridPage<Section> | null = () => null): GridQueryPort<Section> & {
  readonly calls: TreeCall[];
  /** The reads of one parent's children. */
  childCalls(parentId: string): readonly TreeCall[];
} {
  const calls: TreeCall[] = [];
  return {
    capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
    calls,
    childCalls: (parentId: string): readonly TreeCall[] => calls.filter(({ query }) => query.parentId === parentId),
    peek: (query: GridTreeQuery) => held(query),
    load: (query: GridTreeQuery, options) =>
      new Promise<Answer>((resolve, rejectLoad) => {
        const settle = async (run: () => void): Promise<void> => {
          await act(async () => {
            run();
            await Promise.resolve();
          });
        };
        calls.push({
          query,
          signal: options.signal,
          answer: () => settle(() => resolve(gridOk(levelOf(query)))),
          fail: (error = { code: "unavailable", message: "down" }) => settle(() => resolve(gridErr(error))),
          reject: () => settle(() => rejectLoad(new Error("lost"))),
        });
      }),
  };
}

/** The section rows' ids, top to bottom. */
function rowIds(): readonly (string | null)[] {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => row.getAttribute("data-row-id"));
}

/** The toggle of a section. */
function toggleOf(title: string): HTMLElement {
  return screen.getByRole("button", { name: `Expand ${title}` });
}

/** Renders the fake tree through `port`, with search and the tree keys. */
function renderTree(port: GridQueryPort<Section>, initial: { readonly expanded?: true } = {}): ReturnType<typeof render> {
  return render(
    <DataTable
      source={port}
      columns={columns}
      getRowId={(section: Section): string => section.id}
      aria-label="Outline"
      features={[expanding(), globalSearch(), keyboardNavigation()]}
      {...(initial.expanded === undefined ? {} : { initialState: { expanded: true } })}
    />,
  );
}

/** Answers every read not answered yet, in order. */
async function answerAll(port: { readonly calls: readonly TreeCall[] }, from = 0): Promise<void> {
  for (const call of port.calls.slice(from)) await call.answer();
}

describe("DataTable over a server tree", () => {
  it("draws the top level with a toggle for each row that has children, and reads a parent's children when it opens", async () => {
    const port = treePort();
    renderTree(port);
    await port.calls.at(0)?.answer();
    expect(rowIds()).toEqual(["approach", "pricing", "notes"]);
    expect(screen.queryByRole("button", { name: "Expand Notes" })).toBeNull();

    fireEvent.click(toggleOf("Approach"));
    const [read] = port.childCalls("approach");
    expect(read?.query).toMatchObject({ parentId: "approach", pagination: { kind: "offset", pageIndex: 0 } });
    expect(toggleOf("Approach").getAttribute("aria-busy")).toBe("true");
    expect(screen.getByText("Loading the rows under Approach")).toBeDefined();
    await read?.answer();
    expect(rowIds()).toEqual(["approach", "design", "architecture", "pricing", "notes"]);
    expect(toggleOf("Approach").getAttribute("aria-busy")).toBeNull();
    const design = screen.getAllByRole("row").find((row) => row.getAttribute("data-row-id") === "design");
    expect(design?.getAttribute("aria-level")).toBe("2");
    expect(toggleOf("Architecture").getAttribute("aria-expanded")).toBe("false");
  });

  it("says when a parent's children could not be read, and reads them again on retry", async () => {
    const port = treePort();
    renderTree(port);
    await port.calls.at(0)?.answer();
    fireEvent.click(toggleOf("Approach"));
    await port.childCalls("approach").at(0)?.fail();
    expect(screen.getByText("The rows under Approach could not be loaded")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Load the rows under Approach again" }));
    await port.childCalls("approach").at(1)?.reject();
    expect(screen.getByText("The rows under Approach could not be loaded")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Load the rows under Approach again" }));
    await port.childCalls("approach").at(2)?.answer();
    expect(rowIds()).toContain("design");
  });

  it("opens every level with the state open throughout, each read going on while another settles", async () => {
    const port = treePort();
    const { unmount } = renderTree(port, { expanded: true });
    await port.calls.at(0)?.answer();
    const pricing = port.childCalls("pricing").at(0);
    await port.childCalls("approach").at(0)?.answer();
    expect(pricing?.signal?.aborted).toBe(false);
    await pricing?.answer();
    expect(rowIds()).toEqual(["approach", "design", "architecture", "pricing", "rates", "notes"]);
    await port.childCalls("architecture").at(0)?.answer();
    expect(rowIds()).toEqual(["approach", "design", "architecture", "api", "pricing", "rates", "notes"]);
    expect(screen.queryByRole("button", { name: "Expand API documentation" })).toBeNull();
    unmount();
  });

  it("cancels every read on its way when the table goes", async () => {
    const port = treePort();
    const { unmount } = renderTree(port, { expanded: true });
    await port.calls.at(0)?.answer();
    const nested = port.childCalls("approach").at(0);
    expect(nested?.signal?.aborted).toBe(false);
    unmount();
    expect(nested?.signal?.aborted).toBe(true);
  });

  it("cancels the read of a row closed before its children came", async () => {
    const port = treePort();
    renderTree(port);
    await port.calls.at(0)?.answer();
    fireEvent.click(toggleOf("Approach"));
    fireEvent.click(toggleOf("Approach"));
    expect(port.childCalls("approach").at(0)?.signal?.aborted).toBe(true);
    await port.childCalls("approach").at(0)?.answer();
    expect(rowIds()).toEqual(["approach", "pricing", "notes"]);
  });

  it("reads open branches again with a new search, keeps their rows meanwhile, and mutes a row kept for context", async () => {
    const port = treePort();
    renderTree(port);
    await port.calls.at(0)?.answer();
    fireEvent.click(toggleOf("Approach"));
    await port.childCalls("approach").at(0)?.answer();

    const before = port.calls.length;
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "api" } });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 400));
    });
    await answerAll(port, before);
    await answerAll(port, before);
    expect(rowIds()).toEqual(["approach", "architecture"]);
    expect(port.childCalls("approach").at(-1)?.query.search).toBe("api");
    expect(screen.getAllByText(", shown for a match below it").length).toBeGreaterThan(0);
  });

  it("shows the children its port already holds at once, while it reads them again", async () => {
    const port = treePort((query) => (query.parentId === "approach" ? levelOf(query) : null));
    renderTree(port);
    await port.calls.at(0)?.answer();
    fireEvent.click(toggleOf("Approach"));
    expect(rowIds()).toEqual(["approach", "design", "architecture", "pricing", "notes"]);
    expect(port.childCalls("approach")).toHaveLength(1);
    await port.childCalls("approach").at(0)?.answer();
    expect(rowIds()).toEqual(["approach", "design", "architecture", "pricing", "notes"]);
  });

  it("draws the children its read brings over the older ones its port held, the same rows otherwise", async () => {
    const page = levelOf({
      sorting: [],
      filter: null,
      search: "",
      pagination: { kind: "offset", pageIndex: 0, pageSize: 10 },
      grouping: [],
      parentId: "approach",
    });
    const held = { ...page, rows: page.rows.map((row) => ({ ...row, title: `${row.title} (older)` })) };
    const older = (query: GridTreeQuery): GridPage<Section> | null => (query.parentId === "approach" ? held : null);
    const port = treePort(older);
    renderTree(port);
    await port.calls.at(0)?.answer();
    fireEvent.click(toggleOf("Approach"));
    expect(screen.getByText("Design (older)")).toBeTruthy();
    await port.childCalls("approach").at(0)?.answer();
    expect(screen.getByText("Design")).toBeTruthy();
    expect(screen.queryByText("Design (older)")).toBeNull();
  });

  it("settles over a watched port still loading rows that form no tree, whose empty page is new each render", () => {
    const loading: GridQuerySnapshot<Section> = {
      status: "loading",
      page: null,
      stale: false,
      refreshing: false,
      error: null,
      updatedAt: null,
    };
    const port: GridQueryPort<Section> = {
      capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
      load: () => new Promise<Answer>(() => undefined),
      watch: () => ({ current: () => loading, update: () => undefined, refresh: () => undefined, close: () => undefined }),
    };
    renderTree(port);
    expect(rowIds().filter((id) => id !== null)).toEqual([]);
  });
});
