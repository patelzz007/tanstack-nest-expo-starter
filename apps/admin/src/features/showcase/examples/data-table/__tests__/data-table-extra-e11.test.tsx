// @vitest-environment jsdom
// Extra scenario E11, Agent monitoring, over the API's stored runs: loaded newest first with the fleet's key figures,
// filtered by state and sorted by the API, with the stale notice while new rows load, and refreshed with the same query.
import type { GridPage } from "@repo/contracts";
import { type AgentRun, AgentRunSchema } from "@repo/contracts/showcase";
import type { GridLoadError, GridResult } from "@repo/ui-kit-logic";
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  AGENTS_DATASET,
  DataTableExtraE11Example,
  durationText,
  reloadingSource,
} from "@/features/showcase/examples/data-table/data-table-extra-e11";

import { servedDataset, storedRows } from "./data-table-extra-fixtures";
import { expectAccessible, type RenderedFree, renderServed, watchFreeExamples } from "./data-table-free-harness";

const RUNS: readonly AgentRun[] = storedRows(AGENTS_DATASET, AgentRunSchema);

/** The ids of the body rows on screen. */
function shownIds(): readonly string[] {
  return [...document.querySelectorAll<HTMLElement>("tbody tr[data-row-id]")].map((row): string => row.dataset.rowId ?? "");
}

/** The run with `id`. */
function runOf(id: string): AgentRun | undefined {
  return RUNS.find((run) => run.id === id);
}

afterEach((): void => {
  cleanup();
  vi.restoreAllMocks();
});

/** Picks an option of an open Base UI select. */
function pick(name: string): void {
  const option = screen.getByRole("option", { name });
  act((): void => {
    fireEvent.pointerDown(option, { pointerType: "mouse" });
    fireEvent.click(option);
  });
}

afterEach((): void => {
  cleanup();
});

/** Renders E11 over the stored runs. */
async function renderE11(): Promise<RenderedFree> {
  const api = servedDataset(AGENTS_DATASET);
  return renderServed(DataTableExtraE11Example, "Agent runs", api.answer, api.answers);
}

describe("E11 agent monitoring", () => {
  watchFreeExamples();

  beforeEach((): void => {
    // jsdom lays nothing out: the scroll box is 440 tall and every row 41, so the row window has rows to mount.
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(440);
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(1200);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(41);
  });

  it("loads the runs from the API, newest first, with the fleet's key figures", async () => {
    const { asked } = await renderE11();
    expect(asked.at(0)?.query.sorting).toEqual([{ field: "startedAt", direction: "desc", nulls: "last" }]);
    const newest = RUNS.toSorted((left, right) => right.startedAt - left.startedAt).at(0);
    expect(shownIds().at(0)).toBe(newest?.id);
    // Virtualised: far fewer rows are mounted than the fleet has.
    expect(shownIds().length).toBeLessThan(RUNS.length);
    expect(screen.getByRole("region", { name: "Key figures of the fleet" }).textContent).toContain("Stale");
    await expectAccessible();
  });

  it("filters by state on the server, with the stale notice while the new rows load", async () => {
    await renderE11();
    act((): void => {
      fireEvent.click(screen.getByRole("combobox", { name: /State/u }));
    });
    pick("Failed");
    expect(await screen.findByText("Showing earlier results while the new ones load")).toBeTruthy();
    await waitFor((): void => {
      expect(shownIds().every((id) => runOf(id)?.state === "failed")).toBe(true);
    });
    expect(shownIds().length).toBeGreaterThan(0);
  });

  it("sorts on the server, and refreshes with the same query", async () => {
    await renderE11();
    act(() => fireEvent.click(screen.getByRole("button", { name: /^Duration/u })));
    // A number column sorts longest first.
    const longest = Math.max(...RUNS.map((run) => run.durationMs));
    await waitFor((): void => {
      expect(runOf(shownIds().at(0) ?? "")?.durationMs).toBe(longest);
    });

    act(() => fireEvent.click(screen.getByRole("button", { name: "Refresh" })));
    expect(screen.getByText("Asking the server for the latest runs…")).toBeTruthy();
    expect(await screen.findByText(/^Stale means running/u)).toBeTruthy();
    expect(shownIds().length).toBeGreaterThan(0);
  });
});

describe("E11's parts", () => {
  it("writes whole minutes, then hours and minutes", () => {
    expect(durationText(44 * 60_000)).toBe("44 min");
    expect(durationText(60 * 60_000)).toBe("1 h");
    expect(durationText(65 * 60_000)).toBe("1 h 5 min");
  });

  it("reads a page again without peeking, and tells once the read ends", async () => {
    const page: GridResult<GridPage<AgentRun>, GridLoadError> = { ok: true, value: { rows: [], total: 0, nextCursor: null } };
    const answered = vi.fn();
    const source = reloadingSource(
      {
        capabilities: { sorting: true, filtering: true, search: false, grouping: false, totals: true },
        load: () => Promise.resolve(page),
        peek: () => null,
      },
      answered,
    );
    expect(source.peek).toBeUndefined();
    expect(
      await source.load(
        { sorting: [], filter: null, search: "", pagination: { kind: "offset", pageIndex: 0, pageSize: 5 }, grouping: [] },
        {},
      ),
    ).toBe(page);
    expect(answered).toHaveBeenCalledTimes(1);
  });
});
