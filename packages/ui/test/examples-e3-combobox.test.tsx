import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { nth, renderExample } from "./examples-e3.fixtures";

const toast = vi.hoisted(() => vi.fn<(message: string) => void>());
vi.mock("sonner", () => ({ toast }));

type User = ReturnType<typeof userEvent.setup>;

const trigger = (): HTMLElement => nth(screen.getAllByRole("combobox"), 0);

async function open(user: User): Promise<HTMLElement> {
  if (!screen.queryByRole("listbox")) await user.click(trigger());

  return screen.findByRole("listbox");
}

async function close(user: User): Promise<void> {
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
}

/** Picks the first option not yet chosen and returns how it reads. */
async function pick(user: User): Promise<string> {
  const list = await open(user);
  const option = within(list)
    .getAllByRole("option")
    .find(
      (node) =>
        node.getAttribute("aria-selected") !== "true" &&
        node.getAttribute("aria-disabled") !== "true" &&
        !/^(Invite|No members|No labels?$)/.test(node.textContent ?? ""),
    );
  if (!option) throw new Error("nothing left to choose");
  const label = option.textContent ?? "";
  await user.click(option);

  return label;
}

const enabled = Array.from({ length: 28 }, (_, index) => index + 1).filter((number) => ![13, 17, 24, 25, 26].includes(number));

describe("combobox examples", () => {
  it.each(enabled)("c-combobox-%i keeps the option that is picked", async (number) => {
    const user = userEvent.setup();
    await renderExample(`c-combobox-${number}`);
    if (trigger().hasAttribute("disabled") || trigger().getAttribute("aria-disabled") === "true") {
      await user.click(trigger());
      expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

      return;
    }

    const label = await pick(user);
    const list = await open(user);

    const chosen = within(list)
      .getAllByRole("option", { selected: true })
      .map((node) => node.textContent);
    expect(chosen).toContain(label);
    await close(user);
  });

  it("c-combobox-13 shows its choices but cannot be opened", async () => {
    const user = userEvent.setup();
    await renderExample("c-combobox-13");

    expect(screen.getByText("SvelteKit")).toBeInTheDocument();
    await user.click(trigger());

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});

describe("c-combobox-11", () => {
  it("announces the framework submitted with the form", async () => {
    const user = userEvent.setup();
    await renderExample("c-combobox-11");

    await pick(user);
    await user.click(screen.getByRole("button", { name: "Submit" }));

    expect(toast).toHaveBeenCalledWith("You selected Next.js as your framework.");
  });
});

async function choose(user: User, name: RegExp): Promise<void> {
  const list = await open(user);
  await user.click(within(list).getByRole("option", { name }));
}

describe("single-choice comboboxes with their own trigger", () => {
  it.each([21, 22, 23, 27, 28])("c-combobox-%i shows the choice on its trigger", async (number) => {
    const user = userEvent.setup();
    await renderExample(`c-combobox-${number}`);
    const before = trigger().textContent;

    const list = await open(user);
    const options = within(list).getAllByRole("option", { selected: false });
    const labels = options.map((option) => option.textContent);
    await close(user);

    for (const label of labels.filter((text) => !text?.startsWith("Invite"))) {
      const again = await open(user);
      const option = within(again)
        .getAllByRole("option")
        .find((node) => node.textContent === label);
      if (!option) throw new Error(`missing ${label}`);
      await user.click(option);
      await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
    }

    expect(trigger().textContent).not.toBe(before);
  });
});

describe("c-combobox-27", () => {
  it("can be left without a team", async () => {
    const user = userEvent.setup();
    await renderExample("c-combobox-27");
    expect(trigger()).toHaveTextContent("Testo Growth");

    await choose(user, /No team/);

    expect(trigger()).not.toHaveTextContent("Testo Growth");
  });
});

describe("c-combobox-28", () => {
  it("keeps the assignee when an invite is picked, and can unassign", async () => {
    const user = userEvent.setup();
    await renderExample("c-combobox-28");

    await choose(user, /Alex Morgan/);
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
    expect(trigger()).toHaveTextContent("Alex Morgan");

    await choose(user, /Invite/);
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
    expect(trigger()).toHaveTextContent("Alex Morgan");

    await choose(user, /No assignee/);
    expect(trigger()).not.toHaveTextContent("Alex Morgan");
  });
});

/** Toggles options in a multiple combobox, leaving the list open. */
async function toggle(user: User, ...names: RegExp[]): Promise<void> {
  for (const name of names) await choose(user, name);
}

describe("c-combobox-24", () => {
  it("summarises the chosen members on its trigger, and can drop them all", async () => {
    const user = userEvent.setup();
    await renderExample("c-combobox-24");
    expect(trigger()).toHaveTextContent("+1 member");

    await toggle(user, /No members/);
    expect(trigger()).toHaveTextContent(/^Members$/);

    await toggle(user, /Alex Morgan/);
    expect(trigger()).toHaveTextContent("1 member");

    const list = await open(user);
    const rest = within(list)
      .getAllByRole("option", { selected: false })
      .filter((option) => option.textContent !== "No members")
      .map((option) => option.textContent);
    const counts: string[] = [];
    for (const name of rest) {
      const option = within(await open(user))
        .getAllByRole("option")
        .find((node) => node.textContent === name);
      if (!option) throw new Error(`missing ${name}`);
      await user.click(option);
      counts.push(trigger().textContent ?? "");
    }

    expect(counts.join(" ")).toContain("2 members");
    expect(counts.join(" ")).toContain("+1 member");
    expect(counts.join(" ")).toContain(`+${rest.length - 3} members`);
  });
});

describe("c-combobox-26", () => {
  it("summarises the chosen labels on its trigger, and can drop them all", async () => {
    const user = userEvent.setup();
    await renderExample("c-combobox-26");

    await toggle(user, /No label/);
    expect(trigger()).toHaveTextContent("Add label");

    await toggle(user, /Feature/);
    expect(trigger()).toHaveTextContent("Feature");

    await toggle(user, /Bug/);
    expect(trigger()).toHaveTextContent("Selected labels: Feature, Bug");
    expect(trigger()).not.toHaveTextContent("+");

    const list = await open(user);
    const rest = within(list)
      .getAllByRole("option", { selected: false })
      .filter((option) => option.textContent !== "No label");
    for (const option of rest) await user.click(option);
    expect(trigger()).toHaveTextContent("+");
  });
});

describe("c-combobox-25", () => {
  beforeEach(() => {
    // Wednesday.
    vi.setSystemTime(new Date(2026, 2, 11, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const picker = (): HTMLElement => screen.getByRole("dialog", { name: "Pick a date" });
  const findPicker = (): Promise<HTMLElement> => screen.findByRole("dialog", { name: "Pick a date" });
  const closed = (): Promise<void> =>
    waitFor(() => expect(screen.queryByRole("dialog", { name: "Pick a date" })).not.toBeInTheDocument());
  const day = (name: RegExp): HTMLElement => nth(within(picker()).getAllByRole("button", { name }), 0);

  it("sets a preset date and clears it again", async () => {
    const user = userEvent.setup();
    await renderExample("c-combobox-25");
    expect(trigger()).toHaveTextContent("Set start");

    for (const [name, shown] of [
      [/Tomorrow/, "12/03/2026"],
      [/End of week/, "15/03/2026"],
      [/In one week/, "18/03/2026"],
      [/End of month/, "31/03/2026"],
      [/In one month/, "11/04/2026"],
    ] satisfies Array<[RegExp, string]>) {
      const list = await open(user);
      await user.click(within(list).getByRole("option", { name }));
      await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
      expect(trigger().textContent).toBe(name.source);
      expect(shown).toMatch(/^[0-9]{2}\/[0-9]{2}\/2026$/);
      const reopened = await open(user);
      expect(within(reopened).getByRole("option", { name })).toHaveTextContent(shown);
      expect(within(reopened).getByRole("option", { name })).toHaveAttribute("aria-selected", "true");
      await close(user);
    }

    await choose(user, /No date/);
    expect(trigger()).toHaveTextContent("Set start");
  });

  it("rolls the week and month presets over when today already ends them", async () => {
    // Sunday, and the last day of May.
    vi.setSystemTime(new Date(2026, 4, 31, 12));
    const user = userEvent.setup();
    await renderExample("c-combobox-25");

    const list = await open(user);

    expect(within(list).getByRole("option", { name: /End of week/ })).toHaveTextContent("07/06/2026");
    expect(within(list).getByRole("option", { name: /End of month/ })).toHaveTextContent("30/06/2026");
  });

  it("confirms a custom date from the calendar", async () => {
    const user = userEvent.setup();
    await renderExample("c-combobox-25");

    await choose(user, /Custom/);
    const dialog = await findPicker();
    await user.click(day(/March 20/));
    await user.click(within(dialog).getByRole("button", { name: "Confirm" }));

    await closed();
    expect(trigger()).toHaveTextContent("Mar 20");

    // The picker reopens on the chosen date; unpicking it leaves nothing to confirm.
    await choose(user, /Custom/);
    await findPicker();
    await user.click(day(/March 20/));
    expect(within(picker()).getByRole("button", { name: "Confirm" })).toBeDisabled();
    await user.click(within(picker()).getByRole("button", { name: "Dismiss" }));
    await closed();
    expect(trigger()).toHaveTextContent("Mar 20");
  });
});

describe("c-combobox-17", () => {
  it("confirms or cancels from inside its dialog", async () => {
    const user = userEvent.setup();
    await renderExample("c-combobox-17");

    await user.click(screen.getByRole("button", { name: "Open Dialog" }));
    await screen.findByRole("dialog");
    await pick(user);
    await user.click(screen.getByRole("button", { name: "Confirm" }));
    expect(toast).toHaveBeenCalledWith("Framework selected.");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "Open Dialog" }));
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});

describe("c-combobox-6 and c-combobox-7", () => {
  it.each([6, 7])("c-combobox-%i groups the timezones it lists", async (number) => {
    const user = userEvent.setup();
    await renderExample(`c-combobox-${number}`);

    const list = await open(user);

    expect(within(list).getAllByRole("group").length).toBeGreaterThan(1);
  });
});

describe("searching a combobox with options of its own shape", () => {
  it.each([
    [21, "Paused"],
    [22, "Urgent"],
  ])('c-combobox-%i narrows the list to "%s"', async (number, search) => {
    const user = userEvent.setup();
    await renderExample(`c-combobox-${number}`);
    await open(user);

    await user.type(nth(screen.getAllByRole("combobox"), -1), search);

    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(1));
    expect(screen.getByRole("option")).toHaveTextContent(search);
  });
});

describe("combobox examples with a search box", () => {
  interface Search {
    name: string;
    placeholder: string;
    empty: string;
    query: string;
    found: RegExp[];
    labels: string[];
    separators: number;
  }

  const searches: Search[] = [
    {
      name: "c-combobox-23",
      placeholder: "Select lead",
      empty: "No team members found.",
      query: "nadia",
      found: [/Nadia/],
      labels: ["Team members"],
      separators: 0,
    },
    {
      name: "c-combobox-23",
      placeholder: "Select lead",
      empty: "No team members found.",
      query: "no lead",
      found: [/No lead/],
      labels: [],
      separators: 0,
    },
    {
      name: "c-combobox-24",
      placeholder: "Select members",
      empty: "No members found.",
      query: "emma",
      found: [/Emma Carter/],
      labels: [],
      separators: 0,
    },
    {
      name: "c-combobox-24",
      placeholder: "Select members",
      empty: "No members found.",
      query: "remove",
      found: [/No members/],
      labels: [],
      separators: 0,
    },
    {
      name: "c-combobox-24",
      placeholder: "Select members",
      empty: "No members found.",
      query: "em",
      found: [/No members/, /Emma Carter/],
      labels: [],
      separators: 1,
    },
    {
      name: "c-combobox-26",
      placeholder: "Select labels",
      empty: "No labels found.",
      query: "defect",
      found: [/Bug/],
      labels: [],
      separators: 0,
    },
    {
      name: "c-combobox-26",
      placeholder: "Select labels",
      empty: "No labels found.",
      query: "remove",
      found: [/No label/],
      labels: [],
      separators: 0,
    },
    {
      name: "c-combobox-27",
      placeholder: "Select team",
      empty: "No teams found.",
      query: "infrastructure",
      found: [/Atlas Platform/],
      labels: [],
      separators: 0,
    },
    {
      name: "c-combobox-27",
      placeholder: "Select team",
      empty: "No teams found.",
      query: "remove",
      found: [/No team/],
      labels: [],
      separators: 0,
    },
    {
      name: "c-combobox-28",
      placeholder: "Select assignee",
      empty: "No assignees found.",
      query: "backend",
      found: [/Ryan Mitchell/],
      labels: ["Team members"],
      separators: 0,
    },
    {
      name: "c-combobox-28",
      placeholder: "Select assignee",
      empty: "No assignees found.",
      query: "invite",
      found: [/Invite/],
      labels: ["New user"],
      separators: 0,
    },
    {
      name: "c-combobox-28",
      placeholder: "Select assignee",
      empty: "No assignees found.",
      query: "remove",
      found: [/No assignee/],
      labels: [],
      separators: 0,
    },
  ];

  it.each(searches)(
    "$name narrows its list to $query",
    async ({ name, placeholder, empty, query, found, labels, separators }) => {
      const user = userEvent.setup();
      await renderExample(name);
      await open(user);

      await user.type(screen.getByPlaceholderText(placeholder), query);

      const list = screen.getByRole("listbox");
      await waitFor(() => expect(within(list).getAllByRole("option")).toHaveLength(found.length));
      const options = within(list).getAllByRole("option");
      for (const [index, pattern] of found.entries()) expect(options.at(index)).toHaveTextContent(pattern);
      for (const label of ["Team members", "New user"]) {
        expect(within(list).queryAllByText(label)).toHaveLength(labels.includes(label) ? 1 : 0);
      }
      // Inside a listbox the separator is presentational, so it has no role to query.
      expect(list.querySelectorAll('[data-slot="combobox-separator"]')).toHaveLength(separators);
      expect(screen.queryByText(empty)).not.toBeInTheDocument();
      await close(user);
    },
  );

  it.each(searches)("$name says so when nothing matches, after $query", async ({ name, placeholder, empty }) => {
    const user = userEvent.setup();
    await renderExample(name);
    await open(user);

    await user.type(screen.getByPlaceholderText(placeholder), "zzzz");

    expect(await screen.findByText(empty)).toBeInTheDocument();
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    await close(user);
  });
});
