// @vitest-environment jsdom
import type { TeamMemberRow } from "@repo/contracts/showcase";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree14Example, INITIAL_QUEUE, moveMember } from "../data-table-free-14";
import { STORED_MEMBERS } from "./data-table-free-fixtures";
import { expectAccessible, openingQuery, renderServed, rowIds, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Call rota";

/** A member of the starting queue by place. */
function memberAt(place: number): TeamMemberRow {
  const member = STORED_MEMBERS.find((candidate): boolean => candidate.id === INITIAL_QUEUE.at(place));
  if (member === undefined) {
    throw new Error(`no member at ${String(place)}`);
  }
  return member;
}

describe("free example 14, drag rows", () => {
  watchFreeExamples();

  it("lists the eight members the API sends first, with a handle and move buttons each", async () => {
    const { asked } = await renderServed(DataTableFree14Example, TABLE);
    expect(asked.at(0)).toEqual(openingQuery([], 8));
    expect(rowIds(TABLE)).toEqual(INITIAL_QUEUE);
    expect(screen.getByRole("button", { name: `Move ${memberAt(0).name}` })).toBeDefined();
    await expectAccessible();
  });

  it("moves a row down with its button, and the rows follow", async () => {
    await renderServed(DataTableFree14Example, TABLE);
    fireEvent.click(screen.getByRole("button", { name: `Move ${memberAt(0).name} down` }));
    await waitFor((): void => {
      expect(rowIds(TABLE).slice(0, 2)).toEqual([memberAt(1).id, memberAt(0).id]);
    });
  });
});

describe("moveMember", () => {
  const first = INITIAL_QUEUE.at(0) ?? "";
  const last = INITIAL_QUEUE.at(7) ?? "";

  it("puts a row before another", () => {
    const moved = moveMember(INITIAL_QUEUE, { type: "row.move", commandId: "c1", rowId: last, beforeRowId: first });
    expect(moved).toEqual([last, ...INITIAL_QUEUE.slice(0, 7)]);
  });

  it("puts a row at the end when nothing comes after it", () => {
    const moved = moveMember(INITIAL_QUEUE, { type: "row.move", commandId: "c2", rowId: first, beforeRowId: null });
    expect(moved).toEqual([...INITIAL_QUEUE.slice(1), first]);
  });

  it("puts a row at the end when the row after it is gone, and ignores a row it does not hold", () => {
    const moved = moveMember(INITIAL_QUEUE, { type: "row.move", commandId: "c3", rowId: first, beforeRowId: "MEM-9999" });
    expect(moved).toEqual([...INITIAL_QUEUE.slice(1), first]);
    expect(moveMember(INITIAL_QUEUE, { type: "row.move", commandId: "c4", rowId: "MEM-9999", beforeRowId: null })).toBe(
      INITIAL_QUEUE,
    );
  });
});
