import { describe, expect, it } from "vite-plus/test";

import { TEAM_MEMBER_DEPARTMENTS, teamMembersDataset } from "../free/team-members";
import { SAMPLE_AS_OF_MS } from "../toolkit/sample-time";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("free-example data F1, Team members", () => {
  it("passes every dataset check", () => {
    checkDataset(teamMembersDataset);
  });

  it("puts each member in a team of their department, with example.com addresses and activity before the as-of moment", () => {
    const rows = teamMembersDataset.rows().toArray();
    const teamsOf = new Map(
      TEAM_MEMBER_DEPARTMENTS.map((department): [string, readonly string[]] => [department.name, department.teams]),
    );
    for (const row of rows) {
      expect(teamsOf.get(row.department)).toContain(row.team);
      expect(row.email.endsWith("@example.com")).toBe(true);
      expect(row.joinedAt).toBeLessThan(row.lastActiveAt + 1);
      expect(row.lastActiveAt).toBeLessThan(SAMPLE_AS_OF_MS);
      expect(row.bio).toContain(row.team);
    }
    expect(new Set(rows.map((row): string => row.status)).size).toBe(4);
    expect(new Set(rows.map((row): string => row.name)).size).toBe(rows.length);
    expect(fingerprintOf(teamMembersDataset)).toMatchInlineSnapshot(`"8d92d5dc"`);
  });

  it("makes up to its largest size, and no more", () => {
    expect(teamMembersDataset.rows({ size: 5000 }).length).toBe(2000);
  });
});
