import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { format } from "date-fns";
import { Toaster } from "sonner";

import { renderExample } from "./examples-e4.fixtures";

const button = (name: string | RegExp): HTMLElement => screen.getByRole("button", { name });
const gone = (text: string | RegExp): Promise<void> => waitFor(() => expect(screen.queryByText(text)).not.toBeInTheDocument());

describe("collapsible examples", () => {
  it.each([
    ["c-collapsible-1", "Toggle details", "Shipping address"],
    ["c-collapsible-3", "How do I reset my password?", /You can reset your password/],
    ["c-collapsible-4", "Toggle details", "Storage Usage"],
    ["c-collapsible-4", "Billing", null],
    ["c-collapsible-5", "Advanced settings", "Tax Rate (%)"],
  ])("%s: %s shows and hides what is folded away", async (name, trigger, content) => {
    renderExample(name);
    if (content === null) {
      await userEvent.click(button(trigger));
      expect(button(trigger)).toBeEnabled();
      return;
    }
    expect(screen.queryByText(content)).not.toBeInTheDocument();

    await userEvent.click(button(trigger));
    expect(await screen.findByText(content)).toBeInTheDocument();

    await userEvent.click(button(trigger));
    await gone(content);
  });

  it.each([
    ["c-collapsible-2", /notification settings/i, "SMS notifications"],
    ["c-collapsible-6", /successful/, /Updated the core authentication logic/],
    ["c-collapsible-8", /shadcn/, "Last activity:"],
  ])("%s starts open and folds away", async (name, trigger, content) => {
    renderExample(name);
    expect(screen.getByText(content)).toBeInTheDocument();

    await userEvent.click(button(trigger));

    await gone(content);
  });

  it("c-collapsible-7 copies and deletes an API key, then folds the list", async () => {
    const user = userEvent.setup();
    renderExample("c-collapsible-7");
    const openRow = async (index: number): Promise<void> => {
      const trigger = screen.getAllByRole("button", { name: "More options" }).at(index);
      expect(trigger).toBeDefined();
      if (trigger) await user.click(trigger);
    };

    await openRow(1);
    await user.click(await screen.findByRole("menuitem", { name: "Copy key" }));
    await expect(navigator.clipboard.readText()).resolves.toBe("DUILO30454*242SDIFUIP");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());

    await openRow(1);
    expect(await screen.findByRole("menuitem", { name: "Copied" })).toBeInTheDocument();
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    await gone("DUILO30454*242SDIFUIP");
    expect(screen.getByText("AUDO230454*242SDIFPPL")).toBeInTheDocument();
    expect(screen.getByText("IPPODAS230454*242SDI")).toBeInTheDocument();

    await user.click(button("API Keys"));
    await gone("AUDO230454*242SDIFPPL");
  });

  it("c-collapsible-9 moves the active page to the entry pressed", async () => {
    renderExample("c-collapsible-9");
    const row = (name: string): Element | null => screen.getByText(name).closest('[data-slot="item"]');
    await userEvent.click(button("Dashboard"));
    await userEvent.click(await screen.findByRole("button", { name: "Analytics" }));
    await screen.findByText("Historical");
    expect(row("Real-time")).toHaveAttribute("data-active", "true");

    await userEvent.click(screen.getByText("Historical"));

    expect(row("Historical")).toHaveAttribute("data-active", "true");
    expect(row("Real-time")).toHaveAttribute("data-active", "false");
  });

  it("c-collapsible-10 opens folders and selects a file", async () => {
    renderExample("c-collapsible-10");
    const row = (name: string): Element | null => screen.getByText(name).closest('[data-slot="item"]');
    expect(screen.queryByText("login-form.tsx")).not.toBeInTheDocument();

    await userEvent.click(button("components"));
    expect(await screen.findByText("login-form.tsx")).toBeInTheDocument();

    await userEvent.click(screen.getByText("login-form.tsx"));
    expect(row("login-form.tsx")).toHaveAttribute("data-active", "true");
    expect(row("app.tsx")).toHaveAttribute("data-active", "false");
  });
});

describe("command examples", () => {
  it("c-command-1 filters its commands and keeps the calculator disabled", async () => {
    renderExample("c-command-1");
    expect(screen.getByRole("option", { name: /Calculator/ })).toHaveAttribute("aria-disabled", "true");

    await userEvent.type(screen.getByPlaceholderText("Type a command or search..."), "calendar");

    expect(screen.getAllByRole("option").map((node) => node.textContent)).toEqual(["Calendar"]);
  });

  it.each([
    [2, "Open Command", "Type a command or search...", "bill", /Billing/],
    [3, "Open Command", "Type a command or search...", "calend", /Calendar/],
    [4, "Open Command", "Type a command or search...", "inbo", /Inbox/],
    [5, /Search files/, "Search files by name...", "zzzz", "No files found."],
    [6, "Search Users", "Search by name or email...", "sarah", /Sarah Chen/],
    [7, "Quick Actions", "What do you need?", "invite", /Invite Member/],
    [8, "Search Everything", "Search or jump to...", "analytics", /Dashboard Analytics/],
  ])("c-command-%i opens a palette and filters it", async (index, trigger, field, query, match) => {
    renderExample(`c-command-${index}`);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await userEvent.click(button(trigger));
    const dialog = await screen.findByRole("dialog");
    const before = within(dialog).getAllByRole("option").length;
    await userEvent.type(within(dialog).getByPlaceholderText(field), query);

    await waitFor(() => expect(within(dialog).queryAllByRole("option").length).toBeLessThan(before));
    expect(dialog).toHaveTextContent(match instanceof RegExp ? match : new RegExp(match));

    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("c-command-6 badges each user with a role and their initials", async () => {
    renderExample("c-command-6");
    await userEvent.click(button("Search Users"));

    const [first] = await screen.findAllByRole("option");

    expect(first).toHaveTextContent("AJ");
  });
});

describe("hover card examples", () => {
  it.each([
    ["c-hover-card-1", "Hover Me", /A basic hover card/],
    ["c-hover-card-3", /Elena Soroka/, "Joined December 2023"],
    ["c-hover-card-4", "Instant Deployment", /global edge network/],
    ["c-hover-card-5", "View Image", "Visual overview of generated landing page."],
    ["c-hover-card-2", "inline start", /inline start side/],
    ["c-hover-card-2", "left", /the left side/],
    ["c-hover-card-2", "top", /the top side/],
    ["c-hover-card-2", "bottom", /the bottom side/],
    ["c-hover-card-2", "right", /the right side/],
    ["c-hover-card-2", "inline end", /inline end side/],
  ])("%s: hovering %s reveals the card", async (name, trigger, content) => {
    renderExample(name);
    expect(screen.queryByText(content)).not.toBeInTheDocument();

    const [target] = name === "c-hover-card-3" ? screen.getAllByText("Elena Soroka") : [button(trigger)];
    if (target) await userEvent.hover(target);

    expect(await screen.findByText(content)).toBeInTheDocument();
  });

  it("c-hover-card-6 shows a card from inside a dialog", async () => {
    renderExample("c-hover-card-6");
    await userEvent.click(button("Open Dialog"));

    await userEvent.hover(await screen.findByText("Hover me"));

    expect(await screen.findByText(/This hover card appears inside a dialog/)).toBeInTheDocument();
  });

  it("c-hover-card-8 pages through the releases and stops at both ends", async () => {
    renderExample("c-hover-card-8");
    await userEvent.hover(screen.getByText("What's new?"));
    expect(await screen.findByText("v3.2.0")).toBeInTheDocument();
    expect(button("Previous release")).toBeDisabled();

    for (const version of ["v3.1.4", "v3.1.0", "v3.0.0"]) {
      await userEvent.click(button("Next release"));
      expect(screen.getByText(version)).toBeInTheDocument();
    }
    expect(button("Next release")).toBeDisabled();

    await userEvent.click(button("Previous release"));
    expect(screen.getByText("v3.1.0")).toBeInTheDocument();
  });
});

describe("examples that follow the clock", () => {
  beforeEach(() => {
    // Intl stays real, so that the time zone can be stubbed.
    vi.useFakeTimers({
      shouldAdvanceTime: true,
      toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval"],
    });
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("c-hover-card-7 shows the time it labels UTC in UTC, whatever zone the viewer is in", async () => {
    vi.stubEnv("TZ", "Asia/Kolkata");
    vi.setSystemTime(new Date("2026-01-15T01:00:00Z"));
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderExample("c-hover-card-7");

    await user.hover(screen.getByText("about 2 hours ago"));
    await act(() => vi.advanceTimersByTimeAsync(150));

    const row = (await screen.findByText("UTC")).closest("tr");
    // Two hours before 01:00 on the 15th is still the 14th in UTC, and 04:30 on the 15th in Kolkata.
    expect(row).toHaveTextContent("Jan 14, 2026");
    expect(row).toHaveTextContent("11:00:00 PM");
  });

  it.each([
    ["Europe/New_York", "New York"],
    ["", "Local"],
  ])('c-hover-card-7 dates the deploy two hours back in zone "%s"', async (timeZone, label) => {
    // The viewer is in UTC, so that both rows name the same day.
    vi.stubEnv("TZ", "UTC");
    vi.setSystemTime(new Date("2026-01-15T12:00:00Z"));
    const real = Intl.DateTimeFormat().resolvedOptions();
    vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({
      ...real,
      timeZone,
    });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderExample("c-hover-card-7");

    await user.hover(screen.getByText("about 2 hours ago"));
    await act(() => vi.advanceTimersByTimeAsync(150));

    expect(await screen.findByText(label)).toBeInTheDocument();
    expect(screen.getAllByText("Jan 15, 2026")).toHaveLength(2);
    expect(screen.getByText("10:00:00 AM")).toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(screen.getByText(format(new Date(), "hh:mm:ss a"))).toBeInTheDocument();
    expect(screen.queryByText("12:00:00 PM")).not.toBeInTheDocument();
  });

  it("c-avatar-30 turns its loading veil off and on every two seconds", async () => {
    renderExample("c-avatar-30");
    const veil = (): HTMLElement | null => screen.queryByRole("status", { name: "Loading" });
    expect(veil()).toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(veil()).not.toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(veil()).toBeInTheDocument();
  });
});

describe("interactive marker and form examples", () => {
  it("c-marker-6 reverts the change and takes it back", async () => {
    renderExample("c-marker-6");

    await userEvent.click(button("Revert this change"));
    expect(screen.getByText("Change reverted")).toBeInTheDocument();

    await userEvent.click(button("Undo the revert"));
    expect(screen.queryByText("Change reverted")).not.toBeInTheDocument();
    expect(button("Revert this change")).toBeInTheDocument();
  });

  it("c-number-field-6 announces a valid amount and resets the form", async () => {
    render(<Toaster />);
    renderExample("c-number-field-6");
    const input = screen.getByRole("textbox");

    await userEvent.clear(input);
    await userEvent.type(input, "42");
    await userEvent.tab();
    await userEvent.click(button("Submit"));

    expect(await screen.findByText(/submitted with amount: 42/)).toBeInTheDocument();
    expect(input).toHaveValue("5");
  });
});

describe("date selector examples", () => {
  // Only Date is faked, so timers stay real.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0, 0));
  });
  afterEach(() => vi.useRealTimers());

  const day = (date: string): HTMLElement =>
    screen.getAllByRole("button", { name: new RegExp(`${date}(st|nd|rd|th)?, 2026`) }).at(0) ?? document.body;

  it("c-date-selector-1 prints the chosen value as JSON", async () => {
    renderExample("c-date-selector-1");
    // The selector reports its empty draft as it mounts.
    expect(document.querySelector("pre")).not.toHaveTextContent("startDate");

    await userEvent.click(day("January 20"));

    expect(document.querySelector("pre")).toHaveTextContent('"startDate": "01/20/2026"');
    expect(document.querySelector("pre")).toHaveTextContent('"period": "day"');
  });

  it.each([2, 3])("c-date-selector-%i keeps the draft until it is applied", async (index) => {
    renderExample(`c-date-selector-${index}`);
    const trigger = button("Select a date");
    const closed = (): Promise<void> => waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await userEvent.click(trigger);
    await userEvent.click(day("January 20"));
    await userEvent.keyboard("{Escape}");
    await closed();
    expect(trigger).toHaveTextContent("Select a date");

    await userEvent.click(trigger);
    await userEvent.click(day("January 20"));
    await userEvent.click(button("Cancel"));
    await closed();
    expect(trigger).toHaveTextContent("Select a date");

    await userEvent.click(trigger);
    await userEvent.click(button("Apply"));
    await closed();
    expect(trigger).toHaveTextContent("Select a date");

    await userEvent.click(trigger);
    await userEvent.click(day("January 20"));
    await userEvent.click(button("Apply"));
    await closed();
    expect(trigger).toHaveTextContent("01/20/2026");
  });

  it("c-date-selector-4 speaks each language and formats in its way", async () => {
    renderExample("c-date-selector-4");
    const language = async (from: string, to: string): Promise<void> => {
      await userEvent.click(button(new RegExp(from)));
      await userEvent.click(await screen.findByRole("menuitem", { name: new RegExp(to) }));
      await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    };
    const closed = (): Promise<void> => waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await userEvent.click(button("Sélectionner une date"));
    expect(await screen.findByRole("dialog")).toHaveTextContent("Date d'échéance");
    await userEvent.click(button("Annuler"));
    await closed();

    await language("Français", "Deutsch");
    await userEvent.click(button(/Datum/));
    await userEvent.click(day("January 20"));
    await userEvent.click(button("Anwenden"));
    await closed();
    expect(button("20.01.2026")).toBeInTheDocument();

    await language("Deutsch", "English");
    expect(button("01/20/2026")).toBeInTheDocument();
    await language("English", "Español");
    expect(button("20/01/2026")).toBeInTheDocument();
  });
});
