import { act, screen, waitFor, within } from "@testing-library/react";

import { addFilter, chip, condition, dismiss, option, settled, toggle, value } from "./examples-e1-filters.fixtures";
import { setup } from "./examples-e1.fixtures";

// A React "not wrapped in act(...)" warning means a test let state change behind its back.
beforeEach(() => vi.spyOn(console, "error"));
afterEach(() => {
  expect(console.error).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

/** Lets the debounced search run for a while, so that the next keystroke interrupts it. */
const pause = (ms: number): Promise<void> => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));

// Debounce, request and a fresh page of options: more than the default second on a loaded machine.
const SLOW_SEARCH = { timeout: 10_000 };

describe("c-filters-1, the stacked value displays", () => {
  it("stacks people, and keeps Unassigned apart from them", async () => {
    const { user } = setup("c-filters-1");
    expect(value("Assignee")).toHaveTextContent("+1");

    await toggle(user, "Assignee", /Katherine Johnson/);
    expect(value("Assignee")).not.toHaveTextContent("+");
    await toggle(user, "Assignee", /Grace Hopper/, /Alan Turing/);
    expect(value("Assignee")).toHaveTextContent("Ada Lovelace");
    await toggle(user, "Assignee", /Unassigned/);
    expect(value("Assignee")).toHaveTextContent("Unassigned");
    await toggle(user, "Assignee", /Unassigned/);
    expect(value("Assignee")).toHaveTextContent("anyone");
  });

  it("draws one, several and no priorities", async () => {
    const { user } = setup("c-filters-1");
    expect(value("Priority")).toHaveTextContent("Urgent");
    await condition(user, "Priority", "is any of");
    await toggle(user, "Priority", "Low");
    expect(value("Priority")).toHaveTextContent("2");
    await toggle(user, "Priority", "Low", "Urgent");
    expect(value("Priority")).toHaveTextContent("any priority");
  });

  it("draws one, several and no statuses, and prints the query", async () => {
    const { user, container } = setup("c-filters-1");
    await addFilter(user, "Status", "is any of");
    await user.click(await option("In Progress"));
    await dismiss(user);
    expect(value("Status")).toHaveTextContent("In Progress");
    expect(container.querySelector("pre")).toHaveTextContent('"in-progress"');

    await toggle(user, "Status", "Done");
    expect(value("Status")).toHaveTextContent("2");
    await toggle(user, "Status", "Done", "In Progress");
    expect(value("Status")).toHaveTextContent("any status");
  });

  it("pages the contact directory, narrows it and cancels a stale search", async () => {
    const { user } = setup("c-filters-1");
    await addFilter(user, "Contact", "is any of");
    expect(await screen.findByRole("option", { name: "Contact 1" }, SLOW_SEARCH)).toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: "Load more" }, SLOW_SEARCH));
    expect(await screen.findByRole("option", { name: "Contact 50" }, SLOW_SEARCH)).toBeInTheDocument();

    const search = screen.getByRole("combobox", { name: /contact/i });
    await user.type(search, "contact 39");
    await pause(300);
    await user.type(search, "9");
    await pause(200);
    await user.type(search, "9");
    // Results for "contact 399" list Contact 3999 too, then give way to the last search: wait for the settled list.
    await waitFor(() => {
      const options = screen.getAllByRole("option");
      expect(options).toHaveLength(1);
      expect(options.at(0)).toHaveTextContent("Contact 3999");
    }, SLOW_SEARCH);
  });
});

describe("c-filters-4, resolving saved ids", () => {
  it("names a restored view once its people are fetched, and resets it", async () => {
    const { user } = setup("c-filters-4");
    expect(value("Assignee")).toHaveTextContent("+1");

    await user.click(screen.getByRole("button", { name: "Restore saved view" }));
    expect(value("Contact")).toHaveTextContent("4 selected");
    await waitFor(() => expect(value("Contact")).toHaveTextContent("+1"), { timeout: 2000 });
    expect(value("Assignee")).not.toHaveTextContent("+");

    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(screen.queryByRole("button", { name: "Contact filter options" })).not.toBeInTheDocument();
    await toggle(user, "Assignee", /Grace Hopper/, /Alan Turing/, /Katherine Johnson/);
    expect(value("Assignee")).toHaveTextContent("Ada Lovelace");
    await toggle(user, "Assignee", /Ada Lovelace/);
    expect(value("Assignee")).toHaveTextContent("anyone");
  });

  it("searches the directory page by page", async () => {
    const { user } = setup("c-filters-4");
    await addFilter(user, "Contact", "is any of");
    expect(await screen.findByRole("option", { name: /Contact 1$/ }, SLOW_SEARCH)).toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: "Load more" }, SLOW_SEARCH));
    expect(await screen.findByRole("option", { name: /Contact 50$/ }, SLOW_SEARCH)).toBeInTheDocument();

    const search = screen.getByRole("combobox", { name: /contact/i });
    await user.type(search, "contact 49");
    await pause(300);
    await user.type(search, "9");
    await pause(200);
    await user.type(search, "9");
    // "contact 499" lists Contact 4999 too, and is then replaced: click only in the settled list.
    await waitFor(() => {
      const options = screen.getAllByRole("option");
      expect(options).toHaveLength(1);
      expect(options.at(0)).toHaveAccessibleName(/Contact 4999$/);
    }, SLOW_SEARCH);
    await user.click(screen.getByRole("option", { name: /Contact 4999$/ }));
    await dismiss(user);
    expect(value("Contact")).toHaveTextContent("Contact 4999");
  }, 60_000);
});

describe("c-filters-8, custom editors", () => {
  it("toggles channels and draws the leading pick", async () => {
    const { user } = setup("c-filters-8");
    expect(value("Channel")).toHaveTextContent("Web+1");
    await user.click(value("Channel"));
    const editor = within(await screen.findByRole("dialog"));
    await user.click(editor.getByRole("button", { name: "Web" }));
    await user.click(editor.getByRole("button", { name: "iOS" }));
    await dismiss(user);
    expect(value("Channel")).toHaveTextContent("any channel");
  });

  it("picks a plan, closing behind the choice", async () => {
    const { user } = setup("c-filters-8");
    await user.click(value("Plan"));
    await user.click(await screen.findByRole("radio", { name: /Ultimate/ }));
    await settled();
    expect(value("Plan")).toHaveTextContent("Ultimate");
  });

  it("ticks, unticks and clears permissions", async () => {
    const { user } = setup("c-filters-8");
    await addFilter(user, "Permissions", "has any of");
    const read = await screen.findByRole("checkbox", { name: "Read" });
    await user.click(read);
    await user.click(screen.getByRole("checkbox", { name: "Write" }));
    await user.click(read);
    expect(read).not.toBeChecked();
    expect(value("Permissions")).toHaveTextContent("Write");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Clear" }));
    await dismiss(user);
    expect(value("Permissions")).toHaveTextContent("any permission");
  });

  it("flips the second factor", async () => {
    const { user } = setup("c-filters-8");
    expect(value("2FA")).toHaveTextContent("on");
    await user.click(value("2FA"));
    await user.click(await screen.findByRole("switch", { name: "2FA" }));
    await settled();
    expect(value("2FA")).toHaveTextContent("off");
  });

  it("clears the region from the native select, and sets it again", async () => {
    const { user } = setup("c-filters-8");
    await user.click(value("Region"));
    await user.selectOptions(await screen.findByRole("combobox", { name: "Region" }), "");
    await settled();
    expect(chip("Region")).not.toHaveTextContent("EMEA");
    await user.click(value("Region"));
    expect(await screen.findByRole("combobox", { name: "Region" })).toHaveValue("");
    await user.selectOptions(await screen.findByRole("combobox", { name: "Region" }), "apac");
    await settled();
    expect(value("Region")).toHaveTextContent("APAC");
  });

  it('opens a new region filter on "Any region"', async () => {
    const { user } = setup("c-filters-8");
    await addFilter(user, "Region", "is");
    // The condition step's search box is also named "Region": wait for the select's own option.
    const any = await screen.findByRole("option", { name: "Any region" });
    expect(any.closest("select")).toHaveValue("");
  });

  it("offers a new plan filter with nothing chosen", async () => {
    const { user } = setup("c-filters-8");
    await addFilter(user, "2FA", "is");
    expect(await screen.findByRole("switch", { name: "2FA" })).not.toBeChecked();
    await dismiss(user);
    await addFilter(user, "Plan", "is");
    for (const radio of await screen.findAllByRole("radio")) expect(radio).not.toBeChecked();
    await dismiss(user);
    await addFilter(user, "Region", "is");
    expect(await screen.findByRole("combobox", { name: "Region" })).toHaveValue("");
  });
});
