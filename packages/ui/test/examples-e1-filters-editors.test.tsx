import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";

import { addFilter, chip, condition, dismiss, settled, value } from "./examples-e1-filters.fixtures";
import { setup } from "./examples-e1.fixtures";

const editor = async (): Promise<ReturnType<typeof within>> => within(await screen.findByRole("dialog"));

const open = async (user: UserEvent, field: string): Promise<ReturnType<typeof within>> => {
  await user.click(value(field));
  return editor();
};

const box = (name: string): HTMLElement => screen.getByRole("textbox", { name });

const retype = async (user: UserEvent, target: HTMLElement, text: string): Promise<void> => {
  await user.clear(target);
  if (text) await user.type(target, text);
};

describe("c-filters-9, amount editor", () => {
  it("commits a range from either box and from Apply", async () => {
    const { user } = setup("c-filters-9");
    expect(value("Monthly spend")).toHaveTextContent("$500 to $2,500");

    await open(user, "Monthly spend");
    await retype(user, box("Monthly spend from"), "1,000");
    await user.keyboard("{Enter}");
    await settled();
    expect(value("Monthly spend")).toHaveTextContent("$1,000 to $2,500");

    await open(user, "Monthly spend");
    await retype(user, box("Monthly spend to"), "3000");
    await user.click((await editor()).getByRole("button", { name: "Apply" }));
    await settled();
    expect(value("Monthly spend")).toHaveTextContent("$1,000 to $3,000");
  });

  it("reads a range with one bound as not yet set", async () => {
    const { user } = setup("c-filters-9");
    await condition(user, "Monthly spend", "is greater than or equal to");
    await dismiss(user);
    await condition(user, "Monthly spend", "is between");
    await dismiss(user);
    expect(value("Monthly spend")).toHaveTextContent("any amount");
  });

  it("discards with Escape and with Discard", async () => {
    const { user } = setup("c-filters-9");
    await open(user, "Monthly spend");
    await retype(user, box("Monthly spend from"), "9");
    await user.keyboard("{Escape}");
    await settled();
    await open(user, "Monthly spend");
    await retype(user, box("Monthly spend to"), "9");
    await user.click((await editor()).getByRole("button", { name: "Discard changes" }));
    await settled();
    expect(value("Monthly spend")).toHaveTextContent("$500 to $2,500");
  });

  it("writes no half-finished range", async () => {
    const { user } = setup("c-filters-9");
    await open(user, "Monthly spend");
    await retype(user, box("Monthly spend from"), "abc");
    await user.click((await editor()).getByRole("button", { name: "Apply" }));
    await settled();
    expect(value("Monthly spend")).not.toHaveTextContent("$500");

    await open(user, "Monthly spend");
    expect(box("Monthly spend from")).toHaveValue("");
    expect(box("Monthly spend to")).toHaveValue("");
    await retype(user, box("Monthly spend to"), "7");
    await dismiss(user);
  });

  it("edits one amount under a single-value condition", async () => {
    const { user } = setup("c-filters-9");
    await condition(user, "Monthly spend", "is greater than");
    await dismiss(user);
    await open(user, "Monthly spend");
    await retype(user, box("Monthly spend"), "750");
    await user.keyboard("{Enter}");
    await settled();
    expect(value("Monthly spend")).toHaveTextContent("$750");
    expect(value("Monthly spend")).not.toHaveTextContent(" to ");

    await open(user, "Monthly spend");
    expect(box("Monthly spend")).toHaveValue("750");
    await retype(user, box("Monthly spend"), "");
    await user.click((await editor()).getByRole("button", { name: "Apply" }));
    await settled();
    expect(value("Monthly spend")).not.toHaveTextContent("$750");
  });

  it("starts a new amount filter empty", async () => {
    const { user } = setup("c-filters-9");
    await addFilter(user, "Monthly spend", "is between");
    expect(await screen.findByRole("textbox", { name: "Monthly spend from" })).toHaveValue("");
    await dismiss(user);
    await addFilter(user, "Monthly spend", "is greater than");
    expect(await screen.findByRole("textbox", { name: "Monthly spend" })).toHaveValue("");
  });
});

describe("c-filters-9, keyword list", () => {
  it("collapses a pasted list to its first term and a count", async () => {
    const { user } = setup("c-filters-9");
    await addFilter(user, "Keywords", "has any of");
    const list = await screen.findByRole("textbox", { name: "Keywords" });
    await user.type(list, "alpha{Enter}beta{Enter}gamma");
    await user.keyboard("{Control>}{Enter}{/Control}");
    await settled();
    expect(value("Keywords")).toHaveTextContent("alpha+2");

    await open(user, "Keywords");
    await retype(user, box("Keywords"), "solo");
    await user.click((await editor()).getByRole("button", { name: "Apply" }));
    await settled();
    expect(value("Keywords")).toHaveTextContent("solo");
    expect(value("Keywords")).not.toHaveTextContent("+");

    await open(user, "Keywords");
    await retype(user, box("Keywords"), "other");
    await user.keyboard("{Escape}");
    await settled();
    expect(value("Keywords")).toHaveTextContent("solo");

    await open(user, "Keywords");
    await retype(user, box("Keywords"), "");
    await user.keyboard("{Meta>}{Enter}{/Meta}");
    await settled();
    expect(value("Keywords")).not.toHaveTextContent("solo");

    await open(user, "Keywords");
    await user.click((await editor()).getByRole("button", { name: "Discard changes" }));
    await settled();
  });
});

describe("c-filters-9, access code", () => {
  // jsdom has no hit testing, which the OTP input polls for.
  beforeAll(() => {
    document.elementFromPoint = () => null;
  });
  afterAll(() => {
    Reflect.deleteProperty(document, "elementFromPoint");
  });
  const code = async (): Promise<HTMLElement> => screen.findByRole("textbox", { name: "Access code" });

  it("commits once all six characters are in, upper-cased", async () => {
    const { user } = setup("c-filters-9");
    expect(value("Access code")).toHaveTextContent("R7K2QX");
    await user.click(value("Access code"));
    const input = await code();
    fireEvent.change(input, { target: { value: "ab1" } });
    expect(input).toHaveValue("AB1");
    fireEvent.change(input, { target: { value: "ab12cd" } });
    await settled();
    expect(value("Access code")).toHaveTextContent("AB12CD");
  });

  it("opens a new one empty", async () => {
    const { user } = setup("c-filters-9");
    await addFilter(user, "Access code", "is");
    expect(await code()).toHaveValue("");
  });
});

describe("c-filters-9, domain", () => {
  it("refuses to commit until the domain has a dot", async () => {
    const { user } = setup("c-filters-9");
    await open(user, "Domain");
    const input = box("Domain");
    await retype(user, input, "acme");
    expect(input).toBeInvalid();
    expect(screen.getByText("Needs a dot, as in acme.com")).toBeInTheDocument();
    expect((await editor()).getByRole("button", { name: "Apply" })).toBeDisabled();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await retype(user, input, "Example.ORG");
    await user.keyboard("{Enter}");
    await settled();
    expect(value("Domain")).toHaveTextContent("example.org");

    await open(user, "Domain");
    await retype(user, box("Domain"), "a.io");
    await user.click((await editor()).getByRole("button", { name: "Apply" }));
    await settled();
    expect(value("Domain")).toHaveTextContent("a.io");

    await open(user, "Domain");
    await retype(user, box("Domain"), "");
    await user.keyboard("{Enter}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await settled();
    await open(user, "Domain");
    await user.click((await editor()).getByRole("button", { name: "Discard changes" }));
    await settled();
    expect(value("Domain")).toHaveTextContent("a.io");
  });

  it("starts a new one empty", async () => {
    const { user } = setup("c-filters-9");
    await addFilter(user, "Domain", "is");
    expect(await screen.findByRole("textbox", { name: "Domain" })).toHaveValue("");
  });
});

describe("c-filters-6, sliders", () => {
  // Base UI hides the range inputs visually, which also hides them from role queries.
  // The popup is looked up on every try: the add flow swaps it for the value step.
  const thumbs = (): Promise<Element[]> =>
    waitFor(() => {
      const found = [...screen.getByRole("dialog").querySelectorAll('input[type="range"]')];
      expect(found).not.toHaveLength(0);
      return found;
    });

  const nudge = async (user: UserEvent, index: number, keys: string): Promise<void> => {
    const target = (await thumbs()).at(index);
    if (!(target instanceof HTMLElement)) throw new Error("no thumb");
    act(() => target.focus());
    await user.keyboard(keys);
  };

  it("writes a range only on Apply or Enter, and draws the band", async () => {
    const { user } = setup("c-filters-6");
    expect(value("Health score")).toHaveTextContent("30 to 70/ 100");

    await open(user, "Health score");
    // A key that neither applies nor discards leaves the popup up.
    await nudge(user, 0, "a{ArrowRight}");
    expect((await editor()).getByText("31 to 70")).toBeInTheDocument();
    expect(value("Health score")).toHaveTextContent("30 to 70");
    await user.keyboard("{Enter}");
    await settled();
    expect(value("Health score")).toHaveTextContent("31 to 70");

    await open(user, "Health score");
    await nudge(user, 1, "{End}");
    await user.click((await editor()).getByRole("button", { name: "Apply" }));
    await settled();
    expect(value("Health score")).toHaveTextContent("31 to 100");
    expect(value("Health score")).not.toHaveTextContent("/");

    await open(user, "Health score");
    await nudge(user, 0, "{Home}{Escape}");
    await settled();
    await open(user, "Health score");
    await user.click((await editor()).getByRole("button", { name: "Discard changes" }));
    await settled();
    expect(value("Health score")).toHaveTextContent("31 to 100");
  });

  it("has one thumb for a single value, filling from the side the condition points to", async () => {
    const { user } = setup("c-filters-6");
    await addFilter(user, "Monthly spend", "is greater than or equal to");
    expect(await thumbs()).toHaveLength(1);
    await nudge(user, 0, "{ArrowRight}{ArrowRight}");
    await user.keyboard("{Enter}");
    await settled();
    expect(value("Monthly spend")).toHaveTextContent("$100/ $5,000");
    const fill = (): Element | null | undefined => chip("Monthly spend").querySelector(".bg-muted > .bg-primary");
    expect(fill()).toHaveAttribute("style", expect.stringContaining("left: 2%"));

    await condition(user, "Monthly spend", "is less than or equal to");
    await settled();
    expect(fill()).toHaveAttribute("style", expect.stringContaining("left: 0%"));
    expect(fill()).toHaveAttribute("style", expect.stringContaining("right: 98%"));
  });

  it("reads a range with one bound as not yet set", async () => {
    const { user } = setup("c-filters-6");
    await addFilter(user, "Monthly spend", "is greater than or equal to");
    await thumbs();
    await nudge(user, 0, "{ArrowRight}");
    await user.keyboard("{Enter}");
    await settled();
    await condition(user, "Monthly spend", "is between");
    await dismiss(user);
    expect(value("Monthly spend")).toHaveTextContent("any amount");
  });

  it("shows the empty wording for a slider never applied", async () => {
    const { user } = setup("c-filters-6");
    await addFilter(user, "Health score", "is between");
    expect(await thumbs()).toHaveLength(2);
    await dismiss(user);
    await addFilter(user, "Monthly spend", "is greater than");
    expect(await thumbs()).toHaveLength(1);
  });
});
