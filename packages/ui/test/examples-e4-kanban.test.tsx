import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { Toaster } from "sonner";

const modules = import.meta.glob<Record<"Pattern", () => ReactElement>>("../src/components/examples/c-kanban-*.tsx", {
  eager: true,
});

function show(index: number): void {
  const module = modules[`../src/components/examples/c-kanban-${index}.tsx`];
  if (!module) throw new Error(`No kanban example ${index}`);
  render(
    <>
      <module.Pattern />
      <Toaster />
    </>,
  );
}

const all = (selector: string, root: ParentNode = document): Element[] => [...root.querySelectorAll(selector)];
const indexInParent = (node: Element): number => [...(node.parentElement?.children ?? [])].indexOf(node);

const COLUMN = '[data-slot="kanban-column"]';
const ITEM = '[data-slot="kanban-item"]';

/** The board as it reads: each column's card values, leaving out the drag overlay. */
const layout = (): (string | null)[][] =>
  all('[data-slot="kanban-board"] ' + COLUMN).map((column) => all(ITEM, column).map((item) => item.getAttribute("data-value")));

const columnOrder = (): (string | null)[] =>
  all('[data-slot="kanban-board"] ' + COLUMN).map((column) => column.getAttribute("data-value"));

// The keyboard sensor attaches its document listener on a timeout.
const tick = (): Promise<void> => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));

async function press(keys: string): Promise<void> {
  await userEvent.keyboard(keys);
  await tick();
}

/** The card's handle, its keyboard drag source. */
function card(value: string): HTMLElement {
  const node = all(`${ITEM}[data-value="${value}"] [data-slot="kanban-item-handle"]`).at(0);
  if (!(node instanceof HTMLElement)) throw new Error(`No card ${value}`);
  return node;
}

/** Picks the card up with the keyboard, one step down, and drops it. */
async function moveDown(value: string): Promise<void> {
  card(value).focus();
  await press("[Space]");
  await press("[ArrowDown]");
  await press("[Space]");
}

/** What the drag overlay's positioned wrapper says about the box it covers. */
function overlayRect(element: Element): DOMRect | undefined {
  const wrapper = element.closest('[style*="position: fixed"]');
  if (!(wrapper instanceof HTMLElement)) return undefined;
  const { left, top, width, height } = wrapper.style;
  return new DOMRect(parseFloat(left), parseFloat(top), parseFloat(width), parseFloat(height));
}

// jsdom has no layout: columns sit side by side, cards stack inside them.
beforeEach(() => {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function rect(this: Element) {
    const dragged = overlayRect(this);
    if (dragged) return dragged;
    const column = this.closest(COLUMN);
    const x = column ? indexInParent(column) * 200 : 0;
    const item = this.closest(ITEM);
    return item ? new DOMRect(x, 40 + indexInParent(item) * 50, 180, 40) : new DOMRect(x, 0, 180, 300);
  });
});
afterEach(() => vi.restoreAllMocks());

describe("kanban examples", () => {
  // c-kanban-6 saves each move on a timer, so its own tests wait for that to finish.
  it.each([1, 2, 3, 4, 5])("c-kanban-%i reorders a card within its column", async (index) => {
    show(index);
    const before = layout();
    const at = before.findIndex((column) => column.length > 1);
    const [first, second, ...rest] = before.at(at) ?? [];

    await moveDown(first ?? "");

    expect(layout()).toEqual(before.with(at, [second ?? "", first ?? "", ...rest]));
  });

  it.each([1, 2])("c-kanban-%i reorders its columns by the handle", async (index) => {
    show(index);
    const [first, second, ...rest] = columnOrder();
    const [handle] = screen.getAllByRole("button", { name: /column$/ });

    handle?.focus();
    await press("[Space]");
    await press("[ArrowRight]");
    await press("[Space]");

    expect(columnOrder()).toEqual([second, first, ...rest]);
  });

  it("c-kanban-2 shows a copy of the card or the column being dragged", async () => {
    show(2);
    const title = (): number => screen.queryAllByText("Add authentication").length;

    card("1").focus();
    await press("[Space]");
    expect(title()).toBe(2);
    await press("[Escape]");

    screen.getByRole("button", { name: "Move Backlog column" }).focus();
    await press("[Space]");
    expect(screen.getAllByText("Backlog")).toHaveLength(2);
    expect(title()).toBe(2);
    await press("[Escape]");
  });

  it.each([
    [0.9, 'Moved to "To Do"', true],
    [0.1, "Could not save. Board restored.", false],
  ])("c-kanban-6 saves a move (chance %s): %s", async (chance, message, kept) => {
    vi.spyOn(Math, "random").mockReturnValue(chance);
    show(6);
    const before = layout();

    await moveDown("1");
    expect(await screen.findByText("Saving board...")).toBeInTheDocument();

    expect(await screen.findByText(message, undefined, { timeout: 3000 })).toBeInTheDocument();
    expect(layout()).toEqual(kept ? [["2", "1", "3"], ...before.slice(1)] : before);
  });

  it("c-kanban-6 names the column it reordered", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.9);
    show(6);

    screen.getByRole("button", { name: "Move To Do column" }).focus();
    await press("[Space]");
    await press("[ArrowRight]");
    await press("[Space]");

    expect(await screen.findByText('Reordered "To Do"', undefined, { timeout: 3000 })).toBeInTheDocument();
  });
});
