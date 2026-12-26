import { screen, waitFor } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";

import { setup } from "./examples-e1.fixtures";

const open = async (user: UserEvent, trigger: Element): Promise<HTMLElement[]> => {
  await user.click(trigger);
  return screen.findAllByRole("option");
};

const closed = (): Promise<void> => waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());

const pickByName = async (user: UserEvent, trigger: Element, name: RegExp): Promise<void> => {
  await open(user, trigger);
  await user.click(screen.getByRole("option", { name }));
};

const combobox = (): HTMLElement => screen.getByRole("combobox");

// Every example whose closed trigger shows the single value picked.
const SINGLE = [1, 2, 3, 4, 5, 6, 8, 9, 11, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33];

describe("select examples", () => {
  it.each(SINGLE)("c-select-%i shows the option picked", async (n) => {
    const { user } = setup(`c-select-${n}`);
    // The eleventh lives inside a dialog.
    const launcher = screen.queryByRole("button", { name: "Open Dialog" });
    if (launcher) await user.click(launcher);
    const trigger = await screen.findByRole("combobox");
    const before = trigger.textContent;
    const options = await open(user, trigger);
    const target = options.filter((option) => option.getAttribute("aria-selected") !== "true").at(-1);
    if (!target) throw new Error("nothing to pick");
    await user.click(target);
    await closed();
    await waitFor(() => expect(trigger.textContent).not.toBe(before));
    const [picked] = (await open(user, trigger)).filter((option) => option.getAttribute("aria-selected") === "true");
    expect(picked).toHaveTextContent(target.textContent ?? "");
  });

  it("c-select-10 is disabled", () => {
    setup("c-select-10");
    expect(combobox()).toBeDisabled();
  });

  it("c-select-7 refuses the disabled option", async () => {
    const { user } = setup("c-select-7");
    await open(user, combobox());
    expect(screen.getByRole("option", { name: "Grapes" })).toHaveAttribute("aria-disabled", "true");
  });

  it("c-select-12 summarises the fruits picked", async () => {
    const { user } = setup("c-select-12");
    const trigger = combobox();
    expect(trigger).toHaveTextContent("Select fruits");
    await pickByName(user, trigger, /^Banana/);
    await waitFor(() => expect(trigger).toHaveTextContent("Banana"));
    await user.click(screen.getByRole("option", { name: "Grapes" }));
    await waitFor(() => expect(trigger).toHaveTextContent("2 fruits selected"));
  });

  it("c-select-23 counts the statuses ticked", async () => {
    const { user } = setup("c-select-23");
    const trigger = combobox();
    expect(trigger).toHaveTextContent("5/6");
    await pickByName(user, trigger, /Canceled/);
    await waitFor(() => expect(trigger).toHaveTextContent("6/6"));
    await user.click(screen.getByRole("option", { name: /Ready/ }));
    await waitFor(() => expect(trigger).toHaveTextContent("5/6"));
  });

  it.each([
    ["c-select-21", /Remix/, "Remix"],
    ["c-select-22", /Banana/, "Banana"],
  ])("%s clears the choice without opening the list", async (name, option, shown) => {
    const { user } = setup(name);
    const trigger = combobox();
    await pickByName(user, trigger, option);
    await closed();
    expect(trigger).toHaveTextContent(shown);
    await user.click(screen.getByRole("button", { name: "Clear selection" }));
    await waitFor(() => expect(trigger).not.toHaveTextContent(shown));
    // The list opens a tick after the press, so give a wrong opening time to happen.
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Clear selection" })).not.toBeInTheDocument();
  });

  it.each([
    ["c-select-21", /Remix/, "Remix"],
    ["c-select-22", /Banana/, "Banana"],
  ])("%s can be cleared from the keyboard", async (name, option, shown) => {
    const { user } = setup(name);
    const trigger = combobox();
    await pickByName(user, trigger, option);
    await closed();
    await waitFor(() => expect(trigger).toHaveFocus());

    await user.tab();
    const clear = screen.getByRole("button", { name: "Clear selection" });
    expect(clear).toHaveFocus();
    expect(clear.tagName).toBe("BUTTON");
    expect(trigger).not.toContainElement(clear);

    await user.keyboard("{Enter}");
    await waitFor(() => expect(trigger).not.toHaveTextContent(shown));
    expect(trigger).toHaveFocus();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});
