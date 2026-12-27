import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast, Toaster } from "sonner";

import { example } from "./examples-e1.fixtures";

const ITEM = '[data-slot="sortable-item"]';

/** The items of one list, in DOM order: the given item and its siblings. */
const siblings = (node: Element): Element[] => {
  const list = node.parentElement;
  return list ? [...list.children].filter((child) => child.matches(ITEM)) : [];
};

const setup = (name: string): void => {
  const Example = example(name);
  render(
    <>
      <Example />
      <Toaster />
    </>,
  );
};

/** The items of the outermost list, or of the list nested in its `n`th item. */
const items = (nested?: number): Element[] => {
  const all = [...document.querySelectorAll(ITEM)];
  const top = all.filter((node) => !node.parentElement?.closest(ITEM));
  if (nested === undefined) return top;
  const parent = top.at(nested);
  if (!parent) throw new Error("no parent item");
  const first = parent.querySelector(ITEM);
  if (!first) throw new Error("no child item");
  return siblings(first);
};

const order = (nested?: number): (string | null)[] => items(nested).map((node) => node.getAttribute("data-value"));

// The keyboard sensor attaches its document listener on a timeout.
const press = async (keys: string): Promise<void> => {
  await userEvent.keyboard(keys);
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
};

const moveFirstDown = async (nested?: number, key = "[ArrowDown]"): Promise<void> => {
  // The handle is the keyboard drag source; an item's own handle comes before any nested one.
  const handle = items(nested).at(0)?.querySelector<HTMLElement>('[data-slot="sortable-item-handle"]');
  if (!handle) throw new Error("nothing to move");
  act(() => handle.focus());
  await press("[Space]");
  await press(key);
  await press("[Space]");
};

beforeEach(() => {
  // jsdom has no layout. Rows stack 50px apart; grid cells run 3 to a row.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const node = this.closest(ITEM);
    if (!node) return new DOMRect(0, 0, 100, 40);
    const index = siblings(node).indexOf(node);
    const grid = node.parentElement?.classList.contains("grid-cols-3") ?? false;
    return grid ? new DOMRect((index % 3) * 110, Math.floor(index / 3) * 50, 100, 40) : new DOMRect(0, index * 50, 100, 40);
  });
});

afterEach(() => {
  toast.dismiss();
  vi.restoreAllMocks();
});

const swapped = (before: (string | null)[]): (string | null)[] => {
  const [first = null, second = null, ...rest] = before;
  return [second, first, ...rest];
};

describe("sortable examples", () => {
  it.each([
    ["c-sortable-1", "[ArrowDown]", /Items reordered successfully/],
    ["c-sortable-2", "[ArrowRight]", /Grid items reordered successfully/],
  ])("%s reorders and announces the new order", async (name, key, message) => {
    setup(name);
    const before = order();
    await moveFirstDown(undefined, key);
    expect(order()).toEqual(swapped(before));
    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it.each([
    ["c-sortable-4", "[ArrowDown]"],
    ["c-sortable-5", "[ArrowDown]"],
    ["c-sortable-6", "[ArrowDown]"],
    ["c-sortable-7", "[ArrowRight]"],
  ])("%s reorders from the keyboard with %s", async (name, key) => {
    setup(name);
    const before = order();
    await moveFirstDown(undefined, key);
    expect(order()).toEqual(swapped(before));
  });

  it("c-sortable-3 reorders the groups", async () => {
    setup("c-sortable-3");
    const before = order();
    await moveFirstDown();
    expect(order()).toEqual(swapped(before));
    expect(await screen.findByText("1. Sizes, 2. Colors, 3. Materials")).toBeInTheDocument();
  });

  it("c-sortable-3 reorders the values inside one group only", async () => {
    setup("c-sortable-3");
    const groups = order();
    const values = order(0);
    const others = order(1);
    await moveFirstDown(0);
    expect(order(0)).toEqual(swapped(values));
    expect(order(1)).toEqual(others);
    expect(order()).toEqual(groups);
    expect(await screen.findByText("1. Black, 2. White, 3. Grey, 4. Green")).toBeInTheDocument();
  });

  it("c-sortable-5 switches a channel off and on", () => {
    setup("c-sortable-5");
    const email = screen.getByRole("switch", { name: "Email" });
    expect(email).toBeChecked();
    fireEvent.click(email);
    expect(email).not.toBeChecked();
    expect(screen.getByRole("switch", { name: "SMS" })).not.toBeChecked();
    fireEvent.click(email);
    expect(email).toBeChecked();
  });

  it.each([
    [0.9, /Saved "Draft the release notes" at position 2/, true],
    [0.1, /Could not save the new order. Restored./, false],
  ])("c-sortable-8 keeps or rolls back the order (random %s)", async (random, message, kept) => {
    vi.spyOn(Math, "random").mockReturnValue(random);
    setup("c-sortable-8");
    const before = order();
    await moveFirstDown();
    expect(order()).toEqual(swapped(before));
    expect(await screen.findByText(message, undefined, { timeout: 3000 })).toBeInTheDocument();
    await waitFor(() => expect(order()).toEqual(kept ? swapped(before) : before));
  });
});
