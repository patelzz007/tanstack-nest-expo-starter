import { screen, waitFor } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";

import { option } from "./examples-e1-filters.fixtures";
import { setup } from "./examples-e1.fixtures";

const node = (id: string): HTMLElement => {
  const found = document.querySelector(`[data-node-id="${id}"]`);
  if (!(found instanceof HTMLElement)) throw new Error(`no row ${id}`);
  return found;
};

/** The newest row of the builder. */
const lastRow = (): HTMLElement => {
  const found = [...document.querySelectorAll('[data-slot="filter-row"]')].at(-1);
  if (!(found instanceof HTMLElement)) throw new Error("no rows");
  return found;
};

const cell = (row: HTMLElement, name: "operator" | "value" | "menu" | "field"): HTMLElement => {
  const found = row.querySelector(`[data-filter-cell="${name}"]`);
  if (!(found instanceof HTMLElement)) throw new Error(`no ${name} cell`);
  return found;
};

const gone = (name: "listbox" | "menu"): Promise<void> => waitFor(() => expect(screen.queryByRole(name)).not.toBeInTheDocument());

const operator = async (user: UserEvent, row: () => HTMLElement, name: string): Promise<void> => {
  await user.click(cell(row(), "operator"));
  await user.click(await option(name));
  await gone("listbox");
};

const menu = async (user: UserEvent, trigger: HTMLElement, name: string): Promise<void> => {
  await user.click(trigger);
  await user.click(await screen.findByRole("menuitem", { name }));
  await gone("menu");
};

/** Closes the value popover that sits on top of the builder. */
const closeValue = async (user: UserEvent): Promise<void> => {
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
};

const pick = async (user: UserEvent, row: () => HTMLElement, ...names: string[]): Promise<void> => {
  await user.click(cell(row(), "value"));
  for (const name of names) await user.click(await option(name));
  await closeValue(user);
};

const add = async (user: UserEvent, ...steps: (string | RegExp)[]): Promise<void> => {
  const buttons = screen.getAllByRole("button", { name: "Add filter" });
  const footer = buttons.at(-1);
  if (!footer) throw new Error("no add button");
  await user.click(footer);
  for (const step of steps) await user.click(await option(step));
};

const deals = (expected: number): Promise<void> =>
  waitFor(() =>
    expect(document.querySelector('[data-slot="card-description"]')).toHaveTextContent(new RegExp(`^${expected} of 14 deals`)),
  );

const builder = async (): Promise<ReturnType<typeof setup>> => {
  const view = setup("c-filters-10");
  await view.user.click(screen.getByRole("button", { name: /Advanced filter/ }));
  await screen.findByRole("dialog");
  return view;
};

const amountRow = (): HTMLElement => node("seed-2");
const stageRow = (): HTMLElement => node("seed-1");
const regionRow = (): HTMLElement => node("seed-4");

describe("c-filters-10, the deals report", () => {
  it("starts on the saved view and offers Reset only once it changes", async () => {
    const { user } = await builder();
    await deals(7);
    expect(cell(amountRow(), "value")).toHaveTextContent("$25,00010/14");
    expect(screen.getByRole("button", { name: "Reset", hidden: true })).toBeDisabled();

    await menu(user, cell(amountRow(), "menu"), "Negate");
    await deals(5);
    const reset = screen.getByRole("button", { name: "Reset", hidden: true });
    expect(reset).toBeEnabled();
    await user.click(reset);
    await deals(7);
  });

  it("compares amounts with every numeric condition", async () => {
    const { user } = await builder();
    const expected: [string, number][] = [
      ["equals", 4],
      ["does not equal", 8],
      ["over", 7],
      ["under", 5],
      ["at most", 5],
      // A lone bound is not a range yet, so the row stops narrowing.
      ["is between", 4],
      ["is empty", 4],
      ["is not empty", 8],
    ];
    for (const [name, count] of expected) {
      await operator(user, amountRow, name);
      await deals(count);
    }
  });

  it("reads a half range, a whole range and a cleared one", async () => {
    const { user } = await builder();
    await operator(user, amountRow, "is between");
    await user.click(cell(amountRow(), "value"));
    const from = await screen.findByRole("spinbutton", { name: "Amount from" });
    const to = screen.getByRole("spinbutton", { name: "Amount to" });
    await user.clear(from);
    await user.type(from, "20000");
    await user.type(to, "45000{Enter}");
    await deals(6);
    expect(cell(amountRow(), "value")).toHaveTextContent("$20,000 to $45,000");

    await operator(user, amountRow, "is not between");
    await deals(6);

    await user.click(cell(amountRow(), "value"));
    await user.clear(await screen.findByRole("spinbutton", { name: "Amount to" }));
    await user.keyboard("{Enter}");
    await waitFor(() => expect(cell(amountRow(), "value")).toHaveTextContent("$20,000"));
    // The lone bound leaves only the seat count in the "or" group.
    await deals(4);

    await user.click(cell(amountRow(), "value"));
    await user.clear(await screen.findByRole("spinbutton", { name: "Amount from" }));
    await user.keyboard("{Enter}");
    await waitFor(() => expect(cell(amountRow(), "value")).toHaveTextContent("any amount"));
  });

  it("draws one, several and no stages", async () => {
    const { user } = await builder();
    await pick(user, stageRow, "Evaluation");
    expect(cell(stageRow(), "value")).toHaveTextContent("Negotiation");
    await pick(user, stageRow, "Negotiation");
    expect(cell(stageRow(), "value")).toHaveTextContent("any stage");
    await deals(10);
    await operator(user, stageRow, "is none of");
    await pick(user, stageRow, "Closed won");
    expect(cell(stageRow(), "value")).toHaveTextContent("Closed won");
  });

  it("draws one, several and no owners", async () => {
    const { user } = await builder();
    await add(user, "Owner", "is any of", "Ada Lovelace");
    await closeValue(user);
    expect(cell(lastRow(), "value")).toHaveTextContent("Ada Lovelace");
    await deals(2);
    await pick(user, lastRow, "Grace Hopper");
    expect(cell(lastRow(), "value")).toHaveTextContent("2");
    await deals(5);
    await pick(user, lastRow, "Grace Hopper", "Ada Lovelace");
    expect(cell(lastRow(), "value")).toHaveTextContent("anyone");
    await deals(7);
  });

  it("summarises regions past two, and counts the matches", async () => {
    const { user } = await builder();
    expect(cell(regionRow(), "value")).toHaveTextContent("EMEA11/14");
    await operator(user, regionRow, "is any of");
    await pick(user, regionRow, "AMER", "APAC");
    expect(cell(regionRow(), "value")).toHaveTextContent("EMEA, AMER+114/14");
    await operator(user, regionRow, "is none of");
    expect(cell(regionRow(), "value")).toHaveTextContent("0/14");
    await deals(0);
    expect(screen.getByText("No deals match these filters")).toBeInTheDocument();
    await pick(user, regionRow, "EMEA", "AMER", "APAC");
    expect(cell(regionRow(), "value")).toHaveTextContent("any region");
    // With no region picked the row is incomplete and lets every deal through.
    await operator(user, regionRow, "is not");
    await deals(9);
  });

  it("matches account names by their pattern", async () => {
    const { user } = await builder();
    await add(user, /Account/, "Name", "contains");
    await deals(7);
    await user.type(await screen.findByRole("textbox", { name: "Name" }), "toys{Enter}");
    await deals(1);
    expect(cell(lastRow(), "value")).toHaveTextContent("...toys...2/14");
    const counts: [string, number][] = [
      ["does not contain", 6],
      ["starts with", 0],
      ["ends with", 1],
      ["is", 0],
      ["is not", 7],
      ["is empty", 0],
      ["is not empty", 7],
    ];
    for (const [condition, count] of counts) {
      await operator(user, lastRow, condition);
      await deals(count);
    }
  });

  it("inverts a condition that has no opposite", async () => {
    const { user } = await builder();
    await add(user, /Account/, "Name", "starts with");
    await user.type(await screen.findByRole("textbox", { name: "Name" }), "con{Enter}");
    await deals(1);
    await menu(user, cell(lastRow(), "menu"), "Negate");
    await deals(6);
  });

  it("leaves the deals alone while a row has no condition yet", async () => {
    const { user } = await builder();
    await user.click(screen.getByRole("button", { name: "Add filter to this group" }));
    // The row sits in the "or" group; until it has a condition it must not widen the results.
    expect(document.querySelectorAll('[data-slot="filter-row"]').length).toBeGreaterThan(4);
    await deals(7);
  });

  it("switches combinators, keeps an empty group harmless and clears everything", async () => {
    const { user } = await builder();
    await user.click(screen.getByRole("button", { name: "Or, change combinator" }));
    await deals(1);
    await user.click(screen.getByRole("button", { name: "Add group" }));
    await deals(1);
    await user.click(screen.getByRole("button", { name: "Clear all" }));
    await deals(14);
  });

  it("sorts by any column and goes back to page one on a change", async () => {
    const { user } = setup("c-filters-10");
    const first = (): string => screen.getAllByRole("row").at(1)?.textContent ?? "";
    expect(first()).toContain("Contoso Group");
    for (const title of ["Account", "Stage", "Owner", "Seats", "Amount"]) {
      await user.click(screen.getByRole("button", { name: title }));
      const items = screen.queryAllByRole("menuitem");
      const ascending = items.find((item) => item.textContent === "Asc");
      if (ascending) await user.click(ascending);
      await gone("menu");
    }
    expect(first()).toContain("Woodgrove");
    await user.click(screen.getByRole("button", { name: "Go to next page" }));
    expect(first()).not.toContain("Woodgrove");

    await user.click(screen.getByRole("button", { name: /Advanced filter/ }));
    await screen.findByRole("dialog");
    await menu(user, cell(amountRow(), "menu"), "Negate");
    expect(screen.getAllByRole("row", { hidden: true }).at(1)).toHaveTextContent("Fabrikam");
  });
});
