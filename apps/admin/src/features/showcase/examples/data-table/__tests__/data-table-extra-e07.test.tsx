// @vitest-environment jsdom
// Extra scenario E7, Audit log, over a stand-in for the API holding 600 events of the test's own fixture (the API
// holds 100,000 of the same shape): the first cursor page newest first, with the time to the millisecond in a
// <time> element and the whole log's figures; the next page on request; the result and actor filters and the oldest
// first sort asked of the API; and every matching event exported, read from the API past the page loaded.
import type { ShowcaseRow } from "@repo/contracts";
import { AUDIT_LOG_PEOPLE, AUDIT_LOG_SERVICES, type AuditEvent, AuditEventSchema } from "@repo/contracts/showcase";
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  AUDIT_ACTORS,
  AUDIT_DATASET,
  AUDIT_PAGE_SIZE,
  DataTableExtraE07Example,
  millisecondsOf,
  withMilliseconds,
} from "@/features/showcase/examples/data-table/data-table-extra-e07";

import { servedDataset } from "./data-table-extra-fixtures";
import { expectAccessible, type RenderedFree, renderServed, watchFreeExamples } from "./data-table-free-harness";
import { csvLines, exportFile, type MemoryExportSink, memoryExportSink } from "./data-table-wiring-test-kit";

/** The actions, entities and results the fixture cycles through. */
const ACTIONS: readonly AuditEvent["action"][] = [
  "create",
  "update",
  "delete",
  "sign-in",
  "sign-out",
  "export",
  "permission-change",
];
const ENTITIES: readonly AuditEvent["entityType"][] = ["invoice", "customer", "order", "user", "role", "report"];
const RESULTS: readonly AuditEvent["result"][] = ["success", "success", "failure", "denied"];
const ACTORS: readonly string[] = [...AUDIT_LOG_PEOPLE, ...AUDIT_LOG_SERVICES];

/** The item of `list` at `index`, counting round. */
function cycled<TItem>(list: readonly TItem[], index: number): TItem {
  const item = list.at(index % list.length);
  if (item === undefined) throw new Error("The fixture cycles through a list with items.");
  return item;
}

/** Event `index` of the fixture: a fixed step of time apart, the newest last, each field cycled by a different step. */
function auditEvent(index: number): AuditEvent {
  const actor = cycled(ACTORS, index * 3);
  const service = AUDIT_LOG_SERVICES.includes(actor);
  return AuditEventSchema.parse({
    id: `EVT-${String(index + 1).padStart(4, "0")}`,
    at: 1_700_000_000_000 + index * 61_237,
    actorKind: service ? "service" : "user",
    actor,
    actorEmail: service ? null : `person${String(index % 24)}@example.com`,
    action: cycled(ACTIONS, index),
    entityType: cycled(ENTITIES, index * 5),
    entityId: `REC-${String(index % 97)}`,
    result: cycled(RESULTS, index * 3),
    ipAddress: `10.0.${String(index % 250)}.${String((index * 13) % 250)}`,
  });
}

/** A log small enough to filter and sort quickly, and large enough for several pages. */
const SMALL_LOG: readonly AuditEvent[] = Array.from({ length: 600 }, (_, index: number): AuditEvent => auditEvent(index));
const TABLE = "Audit log";

/** The body rows on screen, by id. */
function shownIds(): readonly string[] {
  return [...document.querySelectorAll<HTMLElement>("tbody tr[data-row-id]")].map((row): string => row.dataset.rowId ?? "");
}

/** The event with `id`. */
function eventOf(id: string): AuditEvent | undefined {
  return SMALL_LOG.find((event) => event.id === id);
}

/** Picks an option of an open Base UI select. */
function pick(name: string): void {
  const option = screen.getByRole("option", { name });
  act((): void => {
    fireEvent.pointerDown(option, { pointerType: "mouse" });
    fireEvent.click(option);
  });
}

/** Opens the filter select named like `filter` and picks `option`. */
function filterBy(filter: RegExp, option: string): void {
  act(() => fireEvent.click(screen.getByRole("combobox", { name: filter })));
  pick(option);
}

/** Renders E7 over the small log. */
async function renderE7(exportSink: MemoryExportSink = memoryExportSink()): Promise<RenderedFree> {
  const api = servedDataset(
    AUDIT_DATASET,
    SMALL_LOG.map((event): ShowcaseRow => ({ ...event })),
  );
  return renderServed(
    (): React.JSX.Element => <DataTableExtraE07Example exportSink={exportSink} />,
    TABLE,
    api.answer,
    api.answers,
  );
}

afterEach((): void => {
  cleanup();
  vi.restoreAllMocks();
});

describe("E7 audit log", () => {
  watchFreeExamples();

  beforeEach((): void => {
    // jsdom lays nothing out: the scroll box is 480 tall and every row 41, so the row window has rows to mount.
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(480);
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(1200);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(41);
  });

  it("asks for the first cursor page newest first, and shows it to the millisecond, with the whole log's figures", async () => {
    const { asked } = await renderE7();
    expect(asked.at(0)?.query).toMatchObject({
      sorting: [{ field: "at", direction: "desc" }],
      pagination: { kind: "cursor", cursor: null, pageSize: AUDIT_PAGE_SIZE },
    });
    const newest = SMALL_LOG.toSorted((left, right) => right.at - left.at).at(0);
    expect(shownIds().at(0)).toBe(newest?.id);
    expect(shownIds().length).toBeLessThanOrEqual(AUDIT_PAGE_SIZE);
    const time = document.querySelector<HTMLTimeElement>(`tr[data-row-id="${newest?.id ?? ""}"] time[data-slot="cell-date"]`);
    expect(time?.dateTime).toBe(new Date(newest?.at ?? 0).toISOString());
    expect(time?.textContent).toContain(`.${millisecondsOf(newest?.at ?? 0)}`);
    expect(screen.getByRole("region", { name: "Key figures of the whole log" }).textContent).toContain("100,000");
    await expectAccessible();
  });

  it("loads the next cursor page on request", async () => {
    await renderE7();
    act(() => fireEvent.click(screen.getByRole("button", { name: "Load more" })));
    expect(await screen.findByText(`${String(AUDIT_PAGE_SIZE)} more rows loaded`)).toBeTruthy();
  });

  it("filters by result and by actor on the server, and sorts oldest first", async () => {
    const { asked } = await renderE7();
    filterBy(/Result/u, "Denied");
    await waitFor((): void => {
      expect(shownIds().length).toBeGreaterThan(0);
      expect(shownIds().every((id) => eventOf(id)?.result === "denied")).toBe(true);
    });
    filterBy(/Result/u, "All");
    const service = "nightly-sync";
    filterBy(/Actor/u, service);
    await waitFor((): void => {
      expect(shownIds().length).toBeGreaterThan(0);
      expect(shownIds().every((id) => eventOf(id)?.actor === service)).toBe(true);
    });
    expect(JSON.stringify(asked.at(-1)?.query.filter)).toContain(service);

    act(() => fireEvent.click(screen.getByRole("button", { name: /^When/u })));
    const oldest = SMALL_LOG.filter((event) => event.actor === service)
      .toSorted((left, right) => left.at - right.at)
      .at(0);
    await waitFor((): void => {
      expect(shownIds().at(0)).toBe(oldest?.id);
    });
  });

  it("exports every successful event read from the API, past the page loaded", async () => {
    const user = userEvent.setup();
    const sink = memoryExportSink();
    await renderE7(sink);
    filterBy(/Result/u, "Success");
    const succeeded = SMALL_LOG.filter((event) => event.result === "success");
    expect(succeeded.length).toBeGreaterThan(AUDIT_PAGE_SIZE);
    await waitFor((): void => {
      expect(shownIds().every((id) => eventOf(id)?.result === "success")).toBe(true);
    });
    const { file } = await exportFile(user, sink, "CSV", /^Every matching row/u);
    expect(file?.name).toBe("Audit log.csv");
    const [header, ...lines] = csvLines(file);
    expect(header).toBe("When,Actor,Kind,Action,Entity,Record,Result,IP address");
    expect(lines).toHaveLength(succeeded.length);
    expect(lines.every((line) => line.includes(",success,"))).toBe(true);
  });
});

describe("E7's parts", () => {
  it("lets a filter pick each person of the team, then each service", () => {
    expect(AUDIT_ACTORS).toHaveLength(28);
    expect(AUDIT_ACTORS.at(-1)).toEqual({ value: "import-runner", label: "import-runner" });
  });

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
