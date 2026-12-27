import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { renderExample } from "./examples-e4.fixtures";

const button = (name: string | RegExp): HTMLElement => screen.getByRole("button", { name });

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
    // Nothing is reported until something is picked.
    expect(document.querySelector("pre")).toBeNull();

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
