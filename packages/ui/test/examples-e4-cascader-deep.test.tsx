import { Pattern as Media } from "@repo/ui/components/examples/c-cascader-13";
import { Pattern as Destination } from "@repo/ui/components/examples/c-cascader-14";
import { Pattern as Assets } from "@repo/ui/components/examples/c-cascader-15";
import { Pattern as Markets } from "@repo/ui/components/examples/c-cascader-16";
import { Pattern as Columns } from "@repo/ui/components/examples/c-cascader-17";
import { Pattern as Zones } from "@repo/ui/components/examples/c-cascader-18";
import { Pattern as Workflow } from "@repo/ui/components/examples/c-cascader-19";
import { Pattern as Accounts } from "@repo/ui/components/examples/c-cascader-20";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { UserEvent } from "@testing-library/user-event";

const trigger = (name: string): HTMLElement => screen.getByRole("combobox", { name });
const option = (name: RegExp): Promise<HTMLElement> => screen.findByRole("option", { name }, { timeout: 3000 });
async function pick(user: UserEvent, ...names: RegExp[]): Promise<void> {
  for (const name of names) await user.click(await option(name));
}
/** Walks the highlight onto a branch and opens it, without committing it. */
async function drill(user: UserEvent, name: RegExp): Promise<void> {
  const row = await option(name);
  const list = screen.getByPlaceholderText(/search/i);
  await waitFor(() => expect(list).toHaveFocus());
  for (let step = 0; step < 8 && !row.hasAttribute("data-highlighted"); step += 1) {
    await user.keyboard("{ArrowDown}");
  }
  await waitFor(() => expect(row).toHaveAttribute("data-highlighted"));
  await user.keyboard("{ArrowRight}");
}
const closed = (): Promise<void> => waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());

describe("c-cascader-13", () => {
  it("walks the columns to a feature and shows where it came from", async () => {
    const user = userEvent.setup();
    render(<Media />);
    expect(trigger("Featured media")).toHaveTextContent("Select an item to feature");
    await user.click(trigger("Featured media"));
    await pick(user, /Design system/);
    await pick(user, /Foundations/, /Colour tokens end to end/);
    await closed();

    expect(trigger("Featured media")).toHaveTextContent("Colour tokens end to endFoundations13:24");
  });
});

describe("c-cascader-14", () => {
  it("moves a page and brings that space to the head of the recent run", async () => {
    const user = userEvent.setup();
    render(<Destination />);
    await user.click(trigger("Destination"));
    const recent = await screen.findByRole("group", { name: "Recently used" });
    expect(recent).toHaveTextContent(/^Recently usedProduct/);
    expect(screen.getByRole("group", { name: "All spaces" })).toHaveTextContent("Marketing");

    await pick(user, /Marketing/);
    const [folder] = await screen.findAllByRole("option");
    const name = folder?.textContent ?? "";
    if (folder) await user.click(folder);
    await closed();
    expect(screen.getByText(`Moved to Marketing / ${name}`)).toBeInTheDocument();

    await user.click(trigger("Destination"));
    // The panel reopens on the level it was left on.
    await user.click(await screen.findByRole("button", { name: "Back" }));
    expect(await screen.findByRole("group", { name: "Recently used" })).toHaveTextContent(/^Recently usedMarketing/);
    await user.type(screen.getByPlaceholderText("Search spaces and folders..."), "Runbooks");
    await waitFor(() => expect(screen.queryByRole("group")).not.toBeInTheDocument());
    expect(await option(/Runbooks/)).toHaveTextContent("Engineering");
  });
});

describe("c-cascader-15", () => {
  const slow = { timeout: 4000 };

  it("fetches each level on press, pages the assets and recovers from a failure", async () => {
    const user = userEvent.setup();
    render(<Assets />);
    await user.click(screen.getByRole("button", { name: "Fail the next request" }));
    await user.click(trigger("Release asset"));
    const retry = await screen.findByRole("button", { name: /retry|try again/i }, slow);
    expect(screen.getByRole("button", { name: "Fail the next request" })).toBeEnabled();
    await user.click(retry);

    const [repository] = await screen.findAllByRole("option", {}, slow);
    if (repository) await user.click(repository);
    const release = await screen.findAllByRole("option", { name: /v\d/ }, slow);
    const [first] = release;
    if (first) await user.click(first);
    const more = await screen.findByRole("option", { name: /load more/i }, slow);
    const before = screen.getAllByRole("option").length;
    await user.click(more);
    await waitFor(() => expect(screen.getAllByRole("option").length).toBeGreaterThan(before), slow);

    // Page to the end of the release.
    for (;;) {
      const next = screen.queryByRole("option", { name: /load more/i });
      if (!next) break;
      const listed = screen.getAllByRole("option").length;
      await user.click(next);
      await waitFor(() => expect(screen.getAllByRole("option").length).not.toBe(listed), slow);
    }

    const asset = screen.getAllByRole("option").at(0);
    const name = asset?.textContent ?? "";
    if (asset) await user.click(asset);
    await closed();
    expect(name).toContain("asset-01");
    expect(trigger("Release asset")).toHaveTextContent("asset-01");
  }, 60_000);

  it("abandons a request when it goes away", async () => {
    const user = userEvent.setup();
    // Only the primitive can abort a level's request, so keep hold of its controller.
    const made: AbortController[] = [];
    vi.stubGlobal(
      "AbortController",
      class extends AbortController {
        public constructor() {
          super();
          made.push(this);
        }
      },
    );
    const listen = vi.spyOn(AbortSignal.prototype, "addEventListener");
    render(<Assets />);
    await user.click(trigger("Release asset"));
    // A request listens for the abort once it has started.
    await waitFor(() => expect(listen.mock.contexts.some((signal) => made.some((c) => c.signal === signal))).toBe(true));
    const clear = vi.spyOn(globalThis, "clearTimeout");

    for (const controller of made) controller.abort();

    expect(clear).toHaveBeenCalled();
    clear.mockRestore();
    listen.mockRestore();
    vi.unstubAllGlobals();
  });

  it("starts no timer for a request that is already abandoned", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "AbortController",
      class extends AbortController {
        public constructor() {
          super();
          this.abort();
        }
      },
    );
    const timers = vi.spyOn(globalThis, "setTimeout");
    render(<Assets />);

    await user.click(trigger("Release asset"));
    await screen.findByRole("listbox");

    // 700ms is the example's fake latency, which nothing else here waits for.
    expect(timers.mock.calls.filter(([, delay]) => delay === 700)).toHaveLength(0);
    timers.mockRestore();
    vi.unstubAllGlobals();
  });
});

describe("c-cascader-16", () => {
  // The windowed list measures its rows, and jsdom lays nothing out.
  beforeEach(() => {
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(288);
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(320);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(36);
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(320);
  });
  afterEach(() => vi.restoreAllMocks());

  it("builds the directory after the first frame and picks a market", async () => {
    const user = userEvent.setup();
    render(<Markets />);
    expect(trigger("Market")).toHaveTextContent(/Loading .* markets/);
    await waitFor(() => expect(trigger("Market")).toHaveTextContent("Select a market"), {
      timeout: 4000,
    });
    await user.click(trigger("Market"));
    await pick(user, /Europe/);
    await user.type(screen.getByPlaceholderText(/search/i), "Germany");
    const [market] = await screen.findAllByRole("option", { name: /subscribers/ });
    expect(market).toHaveTextContent(/\d+k subscribers/);
    if (market) await user.click(market);
    await closed();

    expect(trigger("Market")).toHaveTextContent("Germany");
  }, 30_000);
});

describe("c-cascader-17", () => {
  it("chips each column with its full path and drops it from the chip", async () => {
    const user = userEvent.setup();
    render(<Columns />);
    expect(screen.getByText(/No columns yet/)).toBeInTheDocument();
    await user.click(trigger("Report columns"));
    await pick(user, /Customers/, /^Name/, /^Email/);
    await user.keyboard("{Escape}");
    await closed();

    await user.click(screen.getByRole("button", { name: "Remove Customers / Name" }));

    expect(screen.queryByText("Customers / Name")).not.toBeInTheDocument();
    expect(screen.getByText("Customers / Email")).toBeInTheDocument();
  });
});

describe("c-cascader-18", () => {
  it("summarises what the ticks cover and how many countries that is", async () => {
    const user = userEvent.setup();
    render(<Zones />);
    expect(trigger("Shipping destinations")).toHaveTextContent("Select shipping destinations");
    await user.click(trigger("Shipping destinations"));
    const rows = await screen.findAllByRole("treeitem");
    const country = rows.at(2);
    if (country) await user.click(country);
    expect(trigger("Shipping destinations")).toHaveTextContent("Germany· 1 country");

    await user.click(screen.getByRole("treeitem", { name: /^Europe/ }));

    expect(trigger("Shipping destinations")).toHaveTextContent(/Europe· \d+ countries/);
  }, 30_000);
});

describe("c-cascader-19", () => {
  it("sets a field with its group, then resets it two ways", async () => {
    const user = userEvent.setup();
    render(<Workflow />);
    const set = async (): Promise<void> => {
      await user.click(trigger("Workflow field"));
      await pick(user, /^Priority/, /Urgent/);
      await closed();
    };
    await set();
    expect(trigger("Workflow field")).toHaveTextContent("UrgentPriority");
    await user.click(screen.getByRole("button", { name: "Reset field" }));
    expect(trigger("Workflow field")).toHaveTextContent("Set a field");

    await set();
    await user.click(trigger("Workflow field"));
    await screen.findByRole("listbox");
    await user.click(await screen.findByRole("button", { name: /Reset selection/ }));
    expect(trigger("Workflow field")).toHaveTextContent("Set a field");
  });
});

describe("c-cascader-20", () => {
  it("assigns an account or a whole group and clears it", async () => {
    const user = userEvent.setup();
    render(<Accounts />);
    await user.click(trigger("Expense account"));
    // A group is assignable too: pressing it commits it.
    await pick(user, /Travel/);
    await closed();
    expect(trigger("Expense account")).toHaveTextContent("Travel");

    await user.click(screen.getByRole("button", { name: "Clear account" }));
    expect(trigger("Expense account")).toHaveTextContent("Assign an expense account");

    await user.click(trigger("Expense account"));
    await screen.findByRole("option", { name: /Travel/ });
    await drill(user, /Travel/);
    await drill(user, /Lodging/);
    await pick(user, /Hotels/);
    await closed();
    expect(trigger("Expense account")).toHaveTextContent("Hotels");
  });
});
