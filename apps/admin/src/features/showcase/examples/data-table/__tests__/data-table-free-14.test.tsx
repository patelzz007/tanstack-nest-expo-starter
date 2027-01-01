// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import type { TeamMemberRow } from "@/features/showcase/sample-data/data-grid";

import { DataTableFree14Example, INITIAL_QUEUE, moveMember } from "../data-table-free-14";
import { expectAccessible, renderFree, rowIds, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Call rota";
const IDS = INITIAL_QUEUE.map((member): string => member.id);

/** A member of the starting queue by place. */
function memberAt(place: number): TeamMemberRow {
  const member = INITIAL_QUEUE.at(place);
  if (member === undefined) {
    throw new Error(`no member at ${String(place)}`);
  }
  return member;
}

describe("free example 14, drag rows", () => {
  watchFreeExamples();

  it("lists the eight members with a handle and move buttons each", async () => {
    renderFree(DataTableFree14Example);
    expect(rowIds(TABLE)).toEqual(IDS);
    expect(screen.getByRole("button", { name: `Move ${memberAt(0).name}` })).toBeDefined();
    await expectAccessible();
  });

  it("moves a row down with its button, and the rows follow", async () => {
    renderFree(DataTableFree14Example);
    fireEvent.click(screen.getByRole("button", { name: `Move ${memberAt(0).name} down` }));
    await waitFor((): void => {
      expect(rowIds(TABLE).slice(0, 2)).toEqual([memberAt(1).id, memberAt(0).id]);
    });
  });
});

describe("moveMember", () => {
  const first = memberAt(0);
  const last = memberAt(7);

  it("puts a row before another", () => {
    const moved = moveMember(INITIAL_QUEUE, { type: "row.move", commandId: "c1", rowId: last.id, beforeRowId: first.id });
    expect(moved.map((member): string => member.id)).toEqual([last.id, ...IDS.slice(0, 7)]);
  });

  it("puts a row at the end when nothing comes after it", () => {
    const moved = moveMember(INITIAL_QUEUE, { type: "row.move", commandId: "c2", rowId: first.id, beforeRowId: null });
    expect(moved.map((member): string => member.id)).toEqual([...IDS.slice(1), first.id]);
  });

  it("puts a row at the end when the row after it is gone, and ignores a row it does not hold", () => {
    const moved = moveMember(INITIAL_QUEUE, { type: "row.move", commandId: "c3", rowId: first.id, beforeRowId: "MEM-9999" });
    expect(moved.map((member): string => member.id)).toEqual([...IDS.slice(1), first.id]);
    expect(moveMember(INITIAL_QUEUE, { type: "row.move", commandId: "c4", rowId: "MEM-9999", beforeRowId: null })).toBe(
      INITIAL_QUEUE,
    );
  });
});
