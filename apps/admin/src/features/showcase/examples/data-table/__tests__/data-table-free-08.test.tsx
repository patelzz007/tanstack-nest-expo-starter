// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree08Example, MemberDetails, memberLabel } from "../data-table-free-08";
import { FREE_MEMBERS } from "../data-table-free-members";
import { expectAccessible, renderFree, rowIds, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Team members with details";

describe("free example 8, expandable row details", () => {
  watchFreeExamples();

  it("opens a member's bio under their row from the toggle at its start", async () => {
    renderFree(DataTableFree08Example);
    const firstId = rowIds(TABLE).at(0) ?? "";
    const member = FREE_MEMBERS.find((candidate): boolean => candidate.id === firstId);
    expect(member).toBeDefined();
    const toggle = screen.getByRole("button", { name: `Show details for ${memberLabel(firstId)}` });
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(member?.bio ?? "")).toBeDefined();
    await expectAccessible();
  });

  it("shows nothing for a row that is not a member, and names it by its id", () => {
    const { container } = render(<MemberDetails memberId="nobody" />);
    expect(container.textContent).toBe("");
    expect(memberLabel("nobody")).toBe("nobody");
  });
});
