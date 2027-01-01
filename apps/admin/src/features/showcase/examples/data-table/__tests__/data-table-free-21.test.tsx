// @vitest-environment jsdom
import { emptyGridQuery } from "@repo/ui-kit-logic";
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree21Example, NEVER_ANSWERS } from "../data-table-free-21";
import { expectAccessible, renderFree, rowIds, tableNamed, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Members";

describe("free example 21, the loading state", () => {
  watchFreeExamples();

  it("opens loading: a status in the body, the table busy and no rows", async () => {
    renderFree(DataTableFree21Example);
    expect(await screen.findByText("Loading rows")).toBeDefined();
    expect(tableNamed(TABLE).getAttribute("aria-busy")).toBe("true");
    expect(rowIds(TABLE)).toEqual([]);
    await expectAccessible();
  });

  it("shows the rows, and goes back to loading", async () => {
    renderFree(DataTableFree21Example);
    fireEvent.click(screen.getByRole("button", { name: "Show the rows" }));
    expect(rowIds(TABLE)).toHaveLength(5);
    expect(screen.getByText("Every member, loaded.")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Show loading" }));
    expect(await screen.findByText("Loading rows")).toBeDefined();
  });

  it("ends a load as cancelled when its signal aborts", async () => {
    const controller = new AbortController();
    const answer = NEVER_ANSWERS.load(emptyGridQuery(5), { signal: controller.signal });
    controller.abort();
    expect(await answer).toEqual({ ok: false, error: { code: "aborted", message: "The load was cancelled" } });
    // Without a signal the load simply never answers.
    const unanswered = NEVER_ANSWERS.load(emptyGridQuery(5), {});
    expect(await Promise.race([unanswered, Promise.resolve("still waiting")])).toBe("still waiting");
  });
});
