// @vitest-environment jsdom
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree30Example, organisationTree } from "../data-table-free-30";
import { STORED_MEMBERS } from "./data-table-free-fixtures";
import { expectAccessible, renderServed, rowIds, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Organisation";
/** The organisation of the 60 members the API stores. */
const ORGANISATION = organisationTree(STORED_MEMBERS);

describe("free example 30, tree of departments, teams and members", () => {
  watchFreeExamples();

  it("builds departments of teams of members, leaving out the empty ones", async () => {
    const members = ORGANISATION.flatMap((department) => department.children.flatMap((team) => team.children));
    expect(members).toHaveLength(STORED_MEMBERS.length);
    expect(ORGANISATION.every((department): boolean => department.kind === "department")).toBe(true);
    const one = STORED_MEMBERS.slice(0, 1);
    const tree = organisationTree(one);
    expect(tree).toHaveLength(1);
    expect(tree.at(0)?.detail).toBe("1 member");
    expect(tree.at(0)?.children.at(0)?.children.at(0)?.id).toBe(one.at(0)?.id);
    expect(organisationTree([])).toEqual([]);
  });

  it("opens with Engineering and its Platform team expanded, three departments a page", async () => {
    const { asked } = await renderServed(DataTableFree30Example, TABLE);
    expect(asked.at(0)?.datasetId).toBe("team-members");
    const engineering = ORGANISATION.at(0);
    const platform = engineering?.children.find((team): boolean => team.name === "Platform");
    const ids = rowIds(TABLE);
    expect(ids.at(0)).toBe("department-Engineering");
    expect(ids).toContain(platform?.id);
    for (const member of platform?.children ?? []) expect(ids).toContain(member.id);
    expect(ids.filter((id): boolean => id.startsWith("department-"))).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Expand Engineering" }).getAttribute("aria-expanded")).toBe("true");
    await expectAccessible();
  });

  it("opens a closed department with its toggle", async () => {
    await renderServed(DataTableFree30Example, TABLE);
    const second = ORGANISATION.at(1);
    if (second === undefined) throw new Error("one department only");
    fireEvent.click(screen.getByRole("button", { name: `Expand ${second.name}` }));
    for (const team of second.children) expect(rowIds(TABLE)).toContain(team.id);
  });
});
