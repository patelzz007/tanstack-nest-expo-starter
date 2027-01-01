// @vitest-environment jsdom
// Extra scenario E7, Audit log: the whole 100,000-event log renders its first cursor page newest first, with the time
// to the millisecond in a <time> element and the whole log's figures; a smaller log loads the next page, filters by
// result and actor on the server and sorts oldest first. The pretend server: keeps a query's match for its next page,
// filters by instants, refuses an unknown field and answers a cancelled load as aborted.
import type { GridQuery } from "@repo/contracts";
import { emptyGridQuery } from "@repo/ui-kit-logic";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  AUDIT_PAGE_SIZE,
  AUDIT_SERVER_LATENCY_MS,
  AuditLogTable,
  auditEventsOf,
  auditLogPort,
  DataTableExtraE07Example,
  fullAuditKpis,
  fullAuditLog,
  millisecondsOf,
  withMilliseconds,
} from "@/features/showcase/examples/data-table/data-table-extra-e07";
import { AUDIT_LOG_SIZE, auditLogDataset, type AuditEvent } from "@/features/showcase/sample-data/data-grid";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";
import { csvLines, exportFile, memoryExportSink } from "./data-table-wiring-test-kit";

/** A log small enough to filter and sort quickly, and large enough for several pages. */
const SMALL_LOG: readonly AuditEvent[] = auditEventsOf(600);
/** Long enough for the pretend server to answer under a busy run. */
const ANSWERED = { timeout: AUDIT_SERVER_LATENCY_MS * 20 };

/** The body rows on screen, by id. */
function shownIds(): readonly string[] {
  return [...document.querySelectorAll<HTMLElement>("tbody tr[data-row-id]")].map((row): string => row.dataset.rowId ?? "");
}

/** The event with `id`, in `events`. */
function eventOf(events: readonly AuditEvent[], id: string): AuditEvent | undefined {
  return events.find((event) => event.id === id);
}

/** Picks an option of an open Base UI select. */
function pick(name: string): void {
  const option = screen.getByRole("option", { name });
  act((): void => {
    fireEvent.pointerDown(option, { pointerType: "mouse" });
    fireEvent.click(option);
  });
}

/** Waits for the first page to be on screen. */
async function firstPage(): Promise<void> {
  await waitFor((): void => {
    expect(shownIds().length).toBeGreaterThan(0);
  }, ANSWERED);
}

afterEach((): void => {
  cleanup();
});

describe("E7 audit log", () => {
  installJsdomUiShims();
  const errors = vi.fn();

  beforeEach((): void => {
    errors.mockReset();
    vi.spyOn(console, "error").mockImplementation(errors);
    // jsdom lays nothing out: the scroll box is 480 tall and every row 41, so the row window has rows to mount.
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(480);
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(1200);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(41);
  });

  afterEach((): void => {
    vi.restoreAllMocks();
  });

  it("renders the whole log's first page newest first, to the millisecond, with the whole log's figures", async () => {
    const started = performance.now();
    const log = fullAuditLog();
    const made = performance.now() - started;
    expect(log).toHaveLength(AUDIT_LOG_SIZE);
    // Made once: asking again hands back the same rows.
    expect(fullAuditLog()).toBe(log);
    expect(fullAuditKpis()).toBe(fullAuditKpis());
    // The whole log is made in well under the test's time (about a second on a laptop).
    expect(made).toBeLessThan(15_000);

    render(<DataTableExtraE07Example />, { wrapper: UiKitTestProviders });
    await firstPage();
    const newest = log.at(0);
    expect(shownIds().at(0)).toBe(newest?.id);
    expect(shownIds().length).toBeLessThanOrEqual(AUDIT_PAGE_SIZE);
    const time = document.querySelector<HTMLTimeElement>(`tr[data-row-id="${newest?.id ?? ""}"] time[data-slot="cell-date"]`);
    expect(time?.dateTime).toBe(new Date(newest?.at ?? 0).toISOString());
    expect(time?.textContent).toContain(`.${millisecondsOf(newest?.at ?? 0)}`);
    expect(screen.getByRole("region", { name: "Key figures of the whole log" }).textContent).toContain("100,000");
    expect(await accessibilityViolations(document.body)).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  });

  it("loads the next cursor page on request", async () => {
    render(<AuditLogTable events={SMALL_LOG} kpis={auditLogDataset.kpis(SMALL_LOG)} />, { wrapper: UiKitTestProviders });
    await firstPage();
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByText(`${String(AUDIT_PAGE_SIZE)} more rows loaded`, {}, ANSWERED)).toBeTruthy();
    expect(errors).not.toHaveBeenCalled();
  });

  it("filters by result and by actor on the server, and sorts oldest first", async () => {
    render(<AuditLogTable events={SMALL_LOG} kpis={auditLogDataset.kpis(SMALL_LOG)} />, { wrapper: UiKitTestProviders });
    await firstPage();

    act((): void => {
      fireEvent.click(screen.getByRole("combobox", { name: /Result/u }));
    });
    pick("Denied");
    await waitFor((): void => {
      expect(shownIds().length).toBeGreaterThan(0);
      expect(shownIds().every((id) => eventOf(SMALL_LOG, id)?.result === "denied")).toBe(true);
    }, ANSWERED);

    act((): void => {
      fireEvent.click(screen.getByRole("combobox", { name: /Result/u }));
    });
    pick("All");
    const service = "nightly-sync";
    act((): void => {
      fireEvent.click(screen.getByRole("combobox", { name: /Actor/u }));
    });
    pick(service);
    await waitFor((): void => {
      expect(shownIds().length).toBeGreaterThan(0);
      expect(shownIds().every((id) => eventOf(SMALL_LOG, id)?.actor === service)).toBe(true);
    }, ANSWERED);

    fireEvent.click(screen.getByRole("button", { name: /^When/u }));
    const oldest = SMALL_LOG.filter((event) => event.actor === service).at(-1);
    await waitFor((): void => {
      expect(shownIds().at(0)).toBe(oldest?.id);
    }, ANSWERED);
    expect(errors).not.toHaveBeenCalled();
  });
});

describe("E7's export", () => {
  installJsdomUiShims();

  beforeEach((): void => {
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(480);
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(1200);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(41);
  });

  afterEach((): void => {
    vi.restoreAllMocks();
  });

  it("exports every successful event through the server, past the page loaded", async () => {
    const user = userEvent.setup();
    const sink = memoryExportSink();
    render(<AuditLogTable events={SMALL_LOG} kpis={auditLogDataset.kpis(SMALL_LOG)} exportSink={sink} />, {
      wrapper: UiKitTestProviders,
    });
    await firstPage();
    act((): void => {
      fireEvent.click(screen.getByRole("combobox", { name: /Result/u }));
    });
    pick("Success");
    const succeeded = SMALL_LOG.filter((event) => event.result === "success");
    expect(succeeded.length).toBeGreaterThan(AUDIT_PAGE_SIZE);
    await waitFor((): void => {
      expect(shownIds().every((id) => eventOf(SMALL_LOG, id)?.result === "success")).toBe(true);
    }, ANSWERED);
    const { file } = await exportFile(user, sink, "CSV", /^Every matching row/u);
    expect(file?.name).toBe("Audit log.csv");
    const [header, ...lines] = csvLines(file);
    expect(header).toBe("When,Actor,Kind,Action,Entity,Record,Result,IP address");
    expect(lines).toHaveLength(succeeded.length);
    expect(lines.every((line) => line.includes(",success,"))).toBe(true);
  });
});

describe("E7's millisecond time", () => {
  it("writes three digits, the same for an instant before 1970", () => {
    expect(millisecondsOf(1_700_000_000_042)).toBe("042");
    expect(millisecondsOf(-1)).toBe("999");
  });

  it("puts the milliseconds after the seconds, before a 12-hour clock's day period", () => {
    expect(withMilliseconds("14:05:09", 7)).toBe("14:05:09.007");
    expect(withMilliseconds("2:05:09 pm", 250)).toBe("2:05:09.250 pm");
    expect(withMilliseconds("14h05", 1)).toBe("14h05.001");
  });
});

describe("E7's pretend server", () => {
  const query: GridQuery = { ...emptyGridQuery(AUDIT_PAGE_SIZE), pagination: { kind: "cursor", cursor: null, pageSize: 10 } };

  beforeEach((): void => {
    vi.useFakeTimers();
  });

  afterEach((): void => {
    vi.useRealTimers();
  });

  it("answers a page after its latency, and the next page from the same match", async () => {
    const port = auditLogPort(SMALL_LOG, 10);
    const first = port.load(query, {});
    await vi.advanceTimersByTimeAsync(10);
    expect(await first).toMatchObject({ ok: true, value: { total: SMALL_LOG.length, nextCursor: "10" } });
    const second = port.load({ ...query, pagination: { kind: "cursor", cursor: "10", pageSize: 10 } }, {});
    await vi.advanceTimersByTimeAsync(10);
    expect(await second).toMatchObject({ ok: true, value: { total: SMALL_LOG.length } });
  });

  it("filters by instants", async () => {
    const cutoff = SMALL_LOG.at(99)?.at ?? 0;
    const answer = auditLogPort(SMALL_LOG, 0).load(
      {
        ...query,
        filter: {
          kind: "group",
          combinator: "and",
          children: [{ kind: "condition", field: "at", operator: "gte", value: cutoff }],
        },
      },
      {},
    );
    await vi.advanceTimersByTimeAsync(0);
    expect(await answer).toMatchObject({ ok: true, value: { total: 100 } });
  });

  it.each(["actor", "actorKind", "action", "entityType", "entityId", "result", "ipAddress"])(
    "sorts by %s itself",
    async (field) => {
      const answer = auditLogPort(SMALL_LOG, 0).load({ ...query, sorting: [{ field, direction: "asc", nulls: "last" }] }, {});
      await vi.advanceTimersByTimeAsync(0);
      expect(await answer).toMatchObject({ ok: true, value: { total: SMALL_LOG.length } });
    },
  );

  it("refuses a field it does not know", async () => {
    const answer = auditLogPort(SMALL_LOG, 0).load(
      { ...query, sorting: [{ field: "password", direction: "asc", nulls: "last" }] },
      {},
    );
    await vi.advanceTimersByTimeAsync(0);
    expect(await answer).toMatchObject({ ok: false, error: { code: "invalid-query" } });
  });

  it("answers a cancelled load as aborted", async () => {
    const controller = new AbortController();
    const answer = auditLogPort(SMALL_LOG, 10).load(query, { signal: controller.signal });
    controller.abort();
    expect(await answer).toMatchObject({ ok: false, error: { code: "aborted" } });
  });
});
