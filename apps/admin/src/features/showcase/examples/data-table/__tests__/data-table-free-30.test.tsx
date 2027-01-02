// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree30Example, groupIdOf } from "../data-table-free-30";
import { STORED_MEMBERS } from "./data-table-free-fixtures";
import { expectAccessible, renderServed, rowIds, tableNamed, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Organisation";

/** The ids of the group rows the table draws, in order. */
function groupIds(): string[] {
  return [...tableNamed(TABLE).querySelectorAll('tr[data-slot="data-table-group-row"]')].map(
    (row): string => row.getAttribute("data-group-id") ?? "",
  );
}

/** The departments of the stored members, by name. */
const DEPARTMENTS = [...new Set(STORED_MEMBERS.map((member): string => member.department))].toSorted();

describe("free example 30, tree of departments, teams and members", () => {
  watchFreeExamples();

  it("names a group by its keys", () => {
    expect(groupIdOf(["Engineering", "Platform"])).toBe('["vEngineering","vPlatform"]');
  });

  it("asks the API for departments of teams, with Engineering and its Platform team open", async () => {
    const { analyses } = await renderServed(DataTableFree30Example, TABLE);
    const grouped = analyses.find(({ request }): boolean => request.kind === "groups" && request.levels.length > 0);
    expect(grouped?.datasetId).toBe("team-members");
    expect(grouped?.request.kind === "groups" ? grouped.request.levels.map(({ field }): string => field) : []).toEqual([
      "department",
      "team",
    ]);
    await waitFor((): void => {
      expect(groupIds()).toContain(groupIdOf(["Engineering", "Platform"]));
    });
    const departments = groupIds().filter((id): boolean => JSON.parse(id).length === 1);
    expect(departments).toEqual(DEPARTMENTS.slice(0, 3).map((name): string => groupIdOf([name])));
    const platform = STORED_MEMBERS.filter((member): boolean => member.department === "Engineering" && member.team === "Platform")
      .toSorted((left, right): number => left.name.localeCompare(right.name, "en"))
      .map((member): string => member.id);
    expect(rowIds(TABLE)).toEqual(platform);
    await expectAccessible();
  });

  it("turns pages of three departments, which the API cuts and counts", async () => {
    const { analyses } = await renderServed(DataTableFree30Example, TABLE);
    await waitFor((): void => {
      expect(groupIds()).toContain(groupIdOf(["Engineering"]));
    });
    expect(screen.getByText(`1–3 of ${String(DEPARTMENTS.length)}`)).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor((): void => {
      expect(groupIds().filter((id): boolean => JSON.parse(id).length === 1)).toEqual(
        DEPARTMENTS.slice(3).map((name): string => groupIdOf([name])),
      );
    });
    expect(screen.getByText(`4–${String(DEPARTMENTS.length)} of ${String(DEPARTMENTS.length)}`)).not.toBeNull();
    const last = analyses.findLast(({ request }): boolean => request.kind === "groups");
    expect(last?.request.kind === "groups" ? last.request.topPage : null).toEqual({ pageIndex: 1 });
  });

  it("opens a closed department with its toggle, showing its teams", async () => {
    await renderServed(DataTableFree30Example, TABLE);
    const second = DEPARTMENTS.find((name): boolean => name !== "Engineering") ?? "";
    const teams = [
      ...new Set(STORED_MEMBERS.filter((member): boolean => member.department === second).map((member) => member.team)),
    ];
    await waitFor((): void => {
      expect(groupIds()).toContain(groupIdOf([second]));
    });
    fireEvent.click(screen.getByRole("button", { name: `Expand Department: ${second}` }));
    await waitFor((): void => {
      for (const team of teams) expect(groupIds()).toContain(groupIdOf([second, team]));
    });
  });
});
