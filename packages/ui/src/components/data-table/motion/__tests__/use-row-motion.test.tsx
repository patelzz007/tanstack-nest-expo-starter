// Playing the row motion (#51 polish; rule 48) with the Web Animations API, in jsdom with a stubbed layout: rows 40 px
// tall, stacked in their order, in a viewport 600 px tall. The tests read which elements `animate` was called on, and
// with what, after each change.
import { act, render } from "@testing-library/react";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { ROW_MOTION } from "../row-motion";
import { ghostOf, measureRows, playRowMotion, rowMotionKeyOf, ROW_MEASURE_LIMIT, useRowMotion } from "../use-row-motion";

/** A row of the harness. */
interface HarnessRow {
  readonly id: string;
  readonly status?: string;
  readonly detail?: boolean;
}

/** The harness's props: its rows, and which parts exist. */
interface HarnessProps {
  readonly rows: readonly HarnessRow[];
  readonly windowed?: boolean;
  readonly moves?: boolean;
  readonly parts?: "both" | "no-table" | "no-viewport";
}

/** A table whose rows the hook animates, with a nested table in a detail panel that it must leave alone. */
function Harness({ rows, windowed = false, moves = true, parts = "both" }: HarnessProps): React.JSX.Element {
  const table = React.useRef<HTMLTableElement | null>(null);
  const viewport = React.useRef<HTMLDivElement | null>(null);
  useRowMotion({ table, viewport, windowed, moves });
  const body = (
    <table ref={parts === "no-table" ? undefined : table} className="w-full text-sm">
      <thead>
        <tr>
          <th>Name</th>
          <th>Age</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row: HarnessRow): React.JSX.Element => (
          <React.Fragment key={row.id}>
            <tr data-row-id={row.id} data-status={row.status}>
              <td>
                <span id={`name-${row.id}`}>{row.id}</span>
              </td>
              <td>1</td>
            </tr>
            {row.detail === true ? (
              <tr data-detail-for={row.id}>
                <td colSpan={2}>
                  <table>
                    <tbody>
                      <tr data-row-id={`${row.id}-nested`}>
                        <td>nested</td>
                      </tr>
                    </tbody>
                  </table>
                </td>
              </tr>
            ) : null}
          </React.Fragment>
        ))}
      </tbody>
    </table>
  );
  return <div ref={parts === "no-viewport" ? undefined : viewport}>{body}</div>;
}

/** A fake animation: `cancel` is recorded, and `finished` settles when the test says. */
interface FakeAnimation {
  readonly element: Element;
  readonly keyframes: readonly Keyframe[];
  readonly options: KeyframeAnimationOptions;
  readonly cancel: ReturnType<typeof vi.fn>;
  readonly finished: Promise<void>;
  readonly finish: () => void;
}

let animations: FakeAnimation[] = [];

/** Rows `ids`, in order. */
function rowsOf(...ids: readonly string[]): readonly HarnessRow[] {
  return ids.map((id: string): HarnessRow => ({ id }));
}

/** The animations started on the row `id` (its `tr`). */
function onRow(id: string): readonly FakeAnimation[] {
  return animations.filter(
    (animation: FakeAnimation): boolean => animation.element instanceof HTMLElement && animation.element.dataset["rowId"] === id,
  );
}

const RECT: DOMRect = {
  x: 0,
  y: 0,
  top: 0,
  left: 0,
  bottom: 600,
  right: 800,
  width: 800,
  height: 600,
  toJSON: (): object => ({}),
};

const OFFSET_TOP = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetTop");
const OFFSET_HEIGHT = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight");

beforeEach((): void => {
  animations = [];
  // Each element sits 40 px below its previous sibling, and is 40 px tall.
  Object.defineProperty(HTMLElement.prototype, "offsetTop", {
    configurable: true,
    get(this: HTMLElement): number {
      const parent = this.parentElement;
      return parent === null ? 0 : [...parent.children].indexOf(this) * 40;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get: (): number => 40 });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(RECT);
  Object.defineProperty(Element.prototype, "animate", {
    configurable: true,
    value(this: Element, keyframes: readonly Keyframe[], options: KeyframeAnimationOptions): FakeAnimation {
      let finish = (): void => undefined;
      const finished = new Promise<void>((resolve): void => {
        finish = resolve;
      });
      const animation: FakeAnimation = {
        element: this,
        keyframes,
        options,
        cancel: vi.fn(),
        finished,
        finish: (): void => finish(),
      };
      animations.push(animation);
      return animation;
    },
  });
});

afterEach((): void => {
  Reflect.deleteProperty(Element.prototype, "animate");
  if (OFFSET_TOP !== undefined) Object.defineProperty(HTMLElement.prototype, "offsetTop", OFFSET_TOP);
  if (OFFSET_HEIGHT !== undefined) Object.defineProperty(HTMLElement.prototype, "offsetHeight", OFFSET_HEIGHT);
  vi.restoreAllMocks();
});

describe("useRowMotion", () => {
  it("animates nothing as the table mounts (a hydrating table stays still), nor on a render that changes no row", () => {
    const { rerender } = render(<Harness rows={rowsOf("a", "b", "c")} />);
    rerender(<Harness rows={rowsOf("a", "b", "c")} />);
    expect(animations).toStrictEqual([]);
  });

  it("glides the rows of a new sort from where they were (FLIP), on transform only", () => {
    const { rerender } = render(<Harness rows={rowsOf("a", "b", "c")} />);
    rerender(<Harness rows={rowsOf("c", "b", "a")} />);
    expect(onRow("c").map((animation: FakeAnimation) => animation.keyframes)).toStrictEqual([
      [{ transform: "translateY(80px)" }, { transform: "none" }],
    ]);
    expect(onRow("a").map((animation: FakeAnimation) => animation.keyframes)).toStrictEqual([
      [{ transform: "translateY(-80px)" }, { transform: "none" }],
    ]);
    expect(onRow("b")).toStrictEqual([]);
    expect(onRow("c").at(0)?.options).toStrictEqual(ROW_MOTION.move);
  });

  it("fades in a new row and fades out a copy of a removed one where it was, then drops the copy", async () => {
    const { container, rerender } = render(<Harness rows={rowsOf("a", "b", "c")} />);
    rerender(<Harness rows={rowsOf("a", "c", "d")} />);
    expect(onRow("d").map((animation: FakeAnimation) => animation.keyframes)).toStrictEqual([[{ opacity: 0 }, { opacity: 1 }]]);
    const ghost = container.querySelector<HTMLTableElement>('[data-slot="data-table-ghost"]');
    expect(ghost).toHaveAttribute("aria-hidden", "true");
    expect(ghost?.inert).toBe(true);
    expect(ghost?.className).toBe("w-full text-sm");
    expect(ghost?.style.top).toBe("40px");
    expect(ghost?.querySelectorAll("col")).toHaveLength(2);
    expect(ghost?.querySelector("[id]")).toBeNull();
    expect(ghost?.querySelector('[data-row-id="b"]')).toHaveTextContent("b");
    const fade = animations.find((animation: FakeAnimation): boolean => animation.element === ghost);
    expect(fade?.options).toStrictEqual({ ...ROW_MOTION.exit, fill: "forwards" });
    await act(async (): Promise<void> => {
      fade?.finish();
      await fade?.finished;
    });
    expect(container.querySelector('[data-slot="data-table-ghost"]')).toBeNull();
  });

  it("fades in a detail panel as it opens, and never follows a nested table's rows", () => {
    const { rerender } = render(<Harness rows={rowsOf("a", "b")} />);
    rerender(<Harness rows={[{ id: "a", detail: true }, { id: "b" }]} />);
    const panel = animations.filter(
      (animation: FakeAnimation): boolean =>
        animation.element instanceof HTMLElement && animation.element.dataset["detailFor"] === "a",
    );
    expect(panel.map((animation: FakeAnimation) => animation.keyframes)).toStrictEqual([[{ opacity: 0 }, { opacity: 1 }]]);
    expect(onRow("b").map((animation: FakeAnimation) => animation.keyframes)).toStrictEqual([
      [{ transform: "translateY(-40px)" }, { transform: "none" }],
    ]);
    expect(onRow("a-nested")).toStrictEqual([]);
  });

  it("flashes each cell of a row just saved in the saved tint, and leaves a running glide alone on a quiet render", () => {
    const { container, rerender } = render(<Harness rows={[{ id: "a", status: "saving" }, { id: "b" }]} />);
    container.querySelector("div")?.style.setProperty("--data-table-flash-saved", "rgb(0, 128, 0)");
    rerender(<Harness rows={[{ id: "b" }, { id: "a", status: "saved" }]} />);
    const cells = animations.filter((animation: FakeAnimation): boolean => animation.element.tagName === "TD");
    expect(cells.map((animation: FakeAnimation) => animation.keyframes)).toStrictEqual([
      [{ backgroundColor: "rgb(0, 128, 0)" }, {}],
      [{ backgroundColor: "rgb(0, 128, 0)" }, {}],
    ]);
    expect(cells.at(0)?.options).toStrictEqual(ROW_MOTION.flash);
    rerender(<Harness rows={[{ id: "b" }, { id: "a", status: "saved" }]} />);
    expect(animations.filter((animation: FakeAnimation): boolean => animation.cancel.mock.calls.length > 0)).toStrictEqual([]);
  });

  it("stops the last change's motion when the next change comes, and all of it when the table goes", () => {
    const { rerender, unmount } = render(<Harness rows={rowsOf("a", "b")} />);
    rerender(<Harness rows={rowsOf("b", "a")} />);
    const first = [...animations];
    rerender(<Harness rows={rowsOf("a", "b")} />);
    expect(first.every((animation: FakeAnimation): boolean => animation.cancel.mock.calls.length === 1)).toBe(true);
    const second = animations.slice(first.length);
    unmount();
    expect(second.every((animation: FakeAnimation): boolean => animation.cancel.mock.calls.length === 1)).toBe(true);
  });

  it("holds still under reduced motion", () => {
    const matchMedia = window.matchMedia;
    window.matchMedia = (query: string): MediaQueryList => ({ ...matchMedia(query), matches: query.includes("reduce") });
    try {
      const { rerender } = render(<Harness rows={rowsOf("a", "b")} />);
      rerender(<Harness rows={rowsOf("b", "a", "c")} />);
      expect(animations).toStrictEqual([]);
    } finally {
      window.matchMedia = matchMedia;
    }
  });

  it("holds still without the Web Animations API, in a windowed body, or with no table or viewport", () => {
    for (const props of [{ windowed: true }, { parts: "no-table" }, { parts: "no-viewport" }] satisfies Partial<HarnessProps>[]) {
      const { rerender, unmount } = render(<Harness rows={rowsOf("a", "b")} {...props} />);
      rerender(<Harness rows={rowsOf("b", "a")} {...props} />);
      unmount();
    }
    Reflect.deleteProperty(Element.prototype, "animate");
    const plain = render(<Harness rows={rowsOf("a", "b")} />);
    plain.rerender(<Harness rows={rowsOf("b", "a")} />);
    plain.unmount();
    expect(animations).toStrictEqual([]);
  });

  it("holds still while the reader scrolls", () => {
    const { container, rerender } = render(<Harness rows={rowsOf("a", "b")} />);
    container.querySelector("div")?.dispatchEvent(new Event("scroll"));
    rerender(<Harness rows={rowsOf("b", "a")} />);
    window.dispatchEvent(new Event("scroll"));
    rerender(<Harness rows={rowsOf("a", "b")} />);
    expect(animations).toStrictEqual([]);
  });

  it("moves nothing where another part moves the rows", () => {
    const { rerender } = render(<Harness rows={rowsOf("a", "b")} moves={false} />);
    rerender(<Harness rows={rowsOf("b", "a", "c")} moves={false} />);
    expect(animations.map((animation: FakeAnimation) => animation.keyframes)).toStrictEqual([[{ opacity: 0 }, { opacity: 1 }]]);
  });

  it("measures no body longer than the limit", () => {
    const many = Array.from({ length: ROW_MEASURE_LIMIT + 1 }, (_, index): string => String(index));
    const { rerender } = render(<Harness rows={rowsOf(...many)} />);
    rerender(<Harness rows={rowsOf(...many.toReversed())} />);
    expect(animations).toStrictEqual([]);
  });
});

describe("the row motion's parts", () => {
  it("keys a row by its id and a panel by its row's id", () => {
    const row = document.createElement("tr");
    expect(rowMotionKeyOf(row)).toBe("row:");
    row.dataset["rowId"] = "7";
    expect(rowMotionKeyOf(row)).toBe("row:7");
    row.dataset["detailFor"] = "7";
    expect(rowMotionKeyOf(row)).toBe("detail:7");
    row.dataset["motionGroup"] = "g1";
    expect(rowMotionKeyOf(row)).toBe("group:g1");
  });

  it("counts a row visible only when it overlaps the band the reader sees", () => {
    const { container } = render(<Harness rows={rowsOf("a", "b", "c")} />);
    const table = container.querySelector("table");
    if (table === null) throw new Error("No table.");
    const rows = [...table.querySelectorAll<HTMLTableRowElement>("tbody > tr")];
    const measured = measureRows(table, rows, { top: 30, bottom: 70 });
    expect(measured.frame.keys).toStrictEqual(["row:a", "row:b", "row:c"]);
    expect([...measured.frame.visible]).toStrictEqual(["row:a", "row:b"]);
    expect(measured.frame.tops.get("row:c")).toBe(80);
  });

  it("copies a row into a table of its own, with the table's column widths", () => {
    const { container } = render(<Harness rows={rowsOf("a")} />);
    const table = container.querySelector("table");
    const row = container.querySelector<HTMLTableRowElement>('tr[data-row-id="a"]');
    if (table === null || row === null) throw new Error("No table.");
    const ghost = ghostOf(row, table, 120);
    expect(ghost.style.top).toBe("120px");
    expect(ghost.style.tableLayout).toBe("fixed");
    expect(ghost.querySelector("col")?.style.width).toBe("0px");
  });

  it("skips a planned row it cannot find, and a flash with no tint", () => {
    const { container } = render(<Harness rows={rowsOf("a")} />);
    const table = container.querySelector("table");
    const viewport = container.querySelector("div");
    if (table === null || viewport === null) throw new Error("No table.");
    const empty = {
      frame: { keys: [], tops: new Map<string, number>(), statuses: new Map<string, string>(), visible: new Set<string>() },
      elements: new Map<string, HTMLTableRowElement>(),
    };
    const running: Animation[] = [];
    playRowMotion(
      {
        kind: "animate",
        entering: ["row:x"],
        moving: [{ key: "row:x", delta: 4 }],
        leaving: [{ key: "row:x", top: 0 }],
        flashing: [{ key: "row:x", tone: "error" }],
      },
      empty,
      new Map(),
      { table, viewport },
      running,
    );
    expect(running).toStrictEqual([]);
  });
});
