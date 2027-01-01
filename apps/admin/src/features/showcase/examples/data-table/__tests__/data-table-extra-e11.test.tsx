// @vitest-environment jsdom
// Extra scenario E11, Agent monitoring: runs loaded through the pretend server's read port (the table's loading state,
// then virtualised rows), filtered by state on the server (the stale notice while the new rows load), sorted by the
// server, refreshed (the refreshing notice), an axe scan and no console error. The port itself: filters, sorts, pages
// and answers a cancelled load as aborted.
import type { GridQuery } from "@repo/contracts";
import { emptyGridQuery } from "@repo/ui-kit-logic";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  durationText,
  AGENT_SERVER_LATENCY_MS,
  agentRunsPort,
  DataTableExtraE11Example,
} from "@/features/showcase/examples/data-table/data-table-extra-e11";
import { agentMonitoringDataset, type AgentRun } from "@/features/showcase/sample-data/data-grid";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

const RUNS: readonly AgentRun[] = agentMonitoringDataset.rows().toArray();
/** Long enough for the pretend server to answer under a busy run. */
const ANSWERED = { timeout: AGENT_SERVER_LATENCY_MS * 10 };

/** The ids of the body rows on screen. */
function shownIds(): readonly string[] {
  return [...document.querySelectorAll<HTMLElement>("tbody tr[data-row-id]")].map((row): string => row.dataset.rowId ?? "");
}

/** The run with `id`. */
function runOf(id: string): AgentRun | undefined {
  return RUNS.find((run) => run.id === id);
}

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

describe("E11 agent monitoring", () => {
  installJsdomUiShims();
  const errors = vi.fn();

  beforeEach((): void => {
    errors.mockReset();
    vi.spyOn(console, "error").mockImplementation(errors);
    // jsdom lays nothing out: the scroll box is 440 tall and every row 41, so the row window has rows to mount.
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(440);
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(1200);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(41);
  });

  afterEach((): void => {
    vi.restoreAllMocks();
  });

  it("loads the runs through the read port, newest first, with the fleet's key figures", async () => {
    render(<DataTableExtraE11Example />, { wrapper: UiKitTestProviders });
    expect(screen.getByText("Loading rows")).toBeTruthy();
    await waitFor((): void => {
      expect(shownIds().length).toBeGreaterThan(0);
    }, ANSWERED);
    const newest = RUNS.toSorted((left, right) => right.startedAt - left.startedAt).at(0);
    expect(shownIds().at(0)).toBe(newest?.id);
    // Virtualised: far fewer rows are mounted than the fleet has.
    expect(shownIds().length).toBeLessThan(RUNS.length);
    expect(screen.getByRole("region", { name: "Key figures of the fleet" }).textContent).toContain("Stale");
    expect(await accessibilityViolations(document.body)).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  });

  it("filters by state on the server, with the stale notice while the new rows load", async () => {
    render(<DataTableExtraE11Example />, { wrapper: UiKitTestProviders });
    await waitFor((): void => {
      expect(shownIds().length).toBeGreaterThan(0);
    }, ANSWERED);
    act((): void => {
      fireEvent.click(screen.getByRole("combobox", { name: /State/u }));
    });
    pick("Failed");
    expect(await screen.findByText("Showing earlier results while the new ones load")).toBeTruthy();
    await waitFor((): void => {
      expect(shownIds().every((id) => runOf(id)?.state === "failed")).toBe(true);
    }, ANSWERED);
    expect(shownIds().length).toBeGreaterThan(0);
    expect(errors).not.toHaveBeenCalled();
  });

  it("sorts on the server, and refreshes with the same query", async () => {
    render(<DataTableExtraE11Example />, { wrapper: UiKitTestProviders });
    await waitFor((): void => {
      expect(shownIds().length).toBeGreaterThan(0);
    }, ANSWERED);
    fireEvent.click(screen.getByRole("button", { name: /^Duration/u }));
    // A number column sorts longest first.
    const longest = Math.max(...RUNS.map((run) => run.durationMs));
    await waitFor((): void => {
      expect(runOf(shownIds().at(0) ?? "")?.durationMs).toBe(longest);
    }, ANSWERED);

    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(screen.getByText("Asking the server for the latest runs…")).toBeTruthy();
    expect(await screen.findByText(/^Stale means running/u, {}, ANSWERED)).toBeTruthy();
    expect(shownIds().length).toBeGreaterThan(0);
    expect(errors).not.toHaveBeenCalled();
  });
});

describe("E11's duration text", () => {
  it("writes whole minutes, then hours and minutes", () => {
    expect(durationText(44 * 60_000)).toBe("44 min");
    expect(durationText(60 * 60_000)).toBe("1 h");
    expect(durationText(65 * 60_000)).toBe("1 h 5 min");
  });
});

describe("E11's pretend server", () => {
  const query: GridQuery = emptyGridQuery(5);

  beforeEach((): void => {
    vi.useFakeTimers();
  });

  afterEach((): void => {
    vi.useRealTimers();
  });

  it("answers a page of the runs after its latency, with the total", async () => {
    const answer = agentRunsPort(RUNS, 100).load(query, {});
    await vi.advanceTimersByTimeAsync(100);
    expect(await answer).toMatchObject({ ok: true, value: { total: RUNS.length } });
  });

  it.each(["agent", "task", "steps", "lastHeartbeatAt", "stale"])("sorts by %s itself", async (field) => {
    const answer = agentRunsPort(RUNS, 0).load({ ...query, sorting: [{ field, direction: "asc", nulls: "last" }] }, {});
    await vi.advanceTimersByTimeAsync(0);
    expect(await answer).toMatchObject({ ok: true, value: { total: RUNS.length } });
  });

  it("answers a cancelled load as aborted", async () => {
    const controller = new AbortController();
    const answer = agentRunsPort(RUNS, 100).load(query, { signal: controller.signal });
    controller.abort();
    expect(await answer).toMatchObject({ ok: false, error: { code: "aborted" } });
  });
});
