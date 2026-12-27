import { Gantt, useGantt, type GanttViewModel, type GanttProps } from "@repo/ui/components/gantt/gantt";
import type {
  GanttDragState,
  GanttEvent,
  GanttResource,
  GanttResourceReorder,
  GanttScale,
} from "@repo/ui/components/gantt/gantt-types";
import { GanttView } from "@repo/ui/components/gantt/gantt-view";
import { act, fireEvent, render, screen } from "@testing-library/react";

// Views read the clock (today, the now line, past bars), so what these tests reach would
// otherwise depend on the day they run. A Wednesday inside the fixtures' month.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-03-18T12:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
});

const at = (iso: string): Date => new Date(iso.includes("T") ? `${iso}Z` : `${iso}T00:00:00Z`);

const resources: GanttResource[] = [
  { id: "brief", title: "Project brief" },
  {
    id: "plan",
    title: "Planning",
    children: [{ id: "scope", title: "Scope review" }],
  },
];

const event = (id: string, resourceId: string, from: string, to: string, more: Partial<GanttEvent> = {}): GanttEvent => ({
  id,
  title: `Task ${id}`,
  resourceId,
  start: at(from),
  end: at(to),
  ...more,
});

const bars: GanttEvent[] = [
  event("1", "brief", "2026-03-10", "2026-03-14", { color: "teal" }),
  event("2", "scope", "2026-03-16", "2026-03-18"),
];

// ----- a layout for jsdom, which has none -----

/** Sizes every element reports; tests change them before or after mounting. */
const size = { view: 400, track: 1000, viewHeight: 200, content: 600, body: 900 };
/** Rects by element, newest rule first; anything unmatched is the 1000px track. */
let rects: ((element: Element) => Partial<DOMRect> | null)[] = [];
let scrolled = new WeakMap<Element, { left: number; top: number }>();
let frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
let observers: FakeResizeObserver[] = [];
const OriginalResizeObserver = window.ResizeObserver;

class FakeResizeObserver implements ResizeObserver {
  private readonly targets = new Set<Element>();

  public constructor(private readonly callback: ResizeObserverCallback) {
    observers.push(this);
  }

  public observe(target: Element): void {
    this.targets.add(target);
  }

  public unobserve(target: Element): void {
    this.targets.delete(target);
  }

  public disconnect(): void {
    this.targets.clear();
  }

  public fire(): void {
    if (this.targets.size > 0) this.callback([], this);
  }
}

const rect = (partial: Partial<DOMRect>): DOMRect => {
  const { left = 0, top = 0, width = 1000, height = 40 } = partial;
  const box = {
    x: left,
    y: top,
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  };
  return { ...box, toJSON: () => box };
};

const scrollOf = (element: Element): { left: number; top: number } => scrolled.get(element) ?? { left: 0, top: 0 };

beforeEach(() => {
  Object.assign(size, { view: 400, track: 1000, viewHeight: 200, content: 600, body: 900 });
  rects = [];
  scrolled = new WeakMap();
  frames = new Map();
  observers = [];
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
    frameId += 1;
    frames.set(frameId, callback);
    return frameId;
  });
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
    frames.delete(id);
  });
  vi.spyOn(Element.prototype, "clientWidth", "get").mockImplementation(function (this: Element) {
    return this.getAttribute("data-slot") === "scroll-area-viewport" ? size.view : size.body;
  });
  vi.spyOn(Element.prototype, "scrollWidth", "get").mockImplementation(() => size.track);
  vi.spyOn(Element.prototype, "clientHeight", "get").mockImplementation(() => size.viewHeight);
  vi.spyOn(Element.prototype, "scrollHeight", "get").mockImplementation(() => size.content);
  vi.spyOn(Element.prototype, "scrollLeft", "get").mockImplementation(function (this: Element) {
    return scrollOf(this).left;
  });
  vi.spyOn(Element.prototype, "scrollLeft", "set").mockImplementation(function (this: Element, left: number) {
    scrolled.set(this, { ...scrollOf(this), left });
  });
  vi.spyOn(Element.prototype, "scrollTop", "get").mockImplementation(function (this: Element) {
    return scrollOf(this).top;
  });
  vi.spyOn(Element.prototype, "scrollTop", "set").mockImplementation(function (this: Element, top: number) {
    scrolled.set(this, { ...scrollOf(this), top });
  });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    for (const rule of rects) {
      const found = rule(this);
      if (found) return rect(found);
    }
    return rect({});
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.stubGlobal("ResizeObserver", OriginalResizeObserver);
  document.body.removeAttribute("style");
  document.head.replaceChildren();
});

/** Makes every scroll viewport compute as right to left, from before it mounts. */
const rightToLeft = (): void => {
  const sheet = document.createElement("style");
  sheet.textContent = '[data-slot="scroll-area-viewport"] { direction: rtl; }';
  document.head.append(sheet);
};

const flushFrames = (): void => {
  act(() => {
    const due = [...frames.values()];
    frames.clear();
    for (const callback of due) callback(0);
  });
};

const resize = (): void => {
  act(() => {
    for (const observer of observers) observer.fire();
  });
};

// ----- the chart under test -----

const instances: GanttViewModel[] = [];

const Probe = (): null => {
  instances.push(useGantt());
  return null;
};

const Chart = (props: GanttProps): React.JSX.Element => (
  <Gantt
    timeZone="UTC"
    defaultDate={at("2026-03-18")}
    defaultScale="month"
    resources={resources}
    defaultEvents={bars}
    infiniteScroll={false}
    initialCenter="anchor"
    {...props}
  >
    <GanttView />
    <Probe />
  </Gantt>
);

const gantt = (): GanttViewModel => {
  const instance = instances.at(-1);
  if (!instance) throw new Error("no chart is mounted");
  return instance;
};

const query = (selector: string, within: ParentNode = document): HTMLElement => {
  const found = within.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`nothing matches ${selector}`);
  return found;
};
const slot = (name: string): HTMLElement => query(`[data-slot="${name}"]`);
const maybe = (name: string): Element | null => document.querySelector(`[data-slot="${name}"]`);
const timeline = (): HTMLElement => query('[data-slot="scroll-area-viewport"]', slot("gantt-timeline-pane"));
const tree = (): HTMLElement => query('[data-slot="scroll-area-viewport"]', slot("gantt-tree-pane"));
const track = (id: string): HTMLElement => query(`[data-gantt-row][data-gantt-resource="${id}"]`);
const rangeStart = (): number => Number(query("[data-gantt-axis]").dataset.ganttRangeStart);
const splitter = (): HTMLElement => screen.getByRole("separator");
const mouse = { pointerId: 1, button: 0, pointerType: "mouse" };

describe("GanttView splitter", () => {
  const pane = (): string => slot("gantt-tree-pane").style.width;

  it("resizes the tree live and reports the width on release", () => {
    const onWidthChange = vi.fn();
    const { rerender } = render(<Chart treePanel={{ onWidthChange }} />);

    fireEvent.pointerDown(splitter(), { ...mouse, clientX: 300 });
    fireEvent.pointerMove(window, { ...mouse, clientX: 350 });
    expect(pane()).toBe("338px");
    expect(document.body.style.cursor).toBe("col-resize");
    // a render mid-drag must not snap the pane back
    rerender(<Chart treePanel={{ onWidthChange }} loading />);
    expect(pane()).toBe("338px");
    fireEvent.pointerUp(window, { ...mouse, pointerId: 2 });
    fireEvent.pointerMove(window, { ...mouse, pointerId: 2, clientX: 600 });
    expect(onWidthChange).not.toHaveBeenCalled();
    fireEvent.pointerUp(window, mouse);

    expect(onWidthChange).toHaveBeenCalledExactlyOnceWith(338);
    expect(pane()).toBe("338px");
    expect(document.body.style.cursor).toBe("");
    expect(splitter()).not.toHaveAttribute("data-resizing");
  });

  it("ignores other buttons, and a release without movement reports nothing", () => {
    const onWidthChange = vi.fn();
    render(<Chart treePanel={{ onWidthChange }} />);

    fireEvent.pointerDown(splitter(), { ...mouse, button: 2, clientX: 300 });
    expect(splitter()).not.toHaveAttribute("data-resizing");
    fireEvent.pointerDown(splitter(), { ...mouse, clientX: 300 });
    fireEvent.pointerCancel(window, mouse);

    expect(onWidthChange).not.toHaveBeenCalled();
  });

  it("inverts the drag and the arrow keys right to left", () => {
    render(<Chart />);
    splitter().style.direction = "rtl";

    fireEvent.pointerDown(splitter(), { ...mouse, clientX: 300 });
    fireEvent.pointerMove(window, { ...mouse, clientX: 350 });
    expect(pane()).toBe("238px");
    fireEvent.pointerUp(window, mouse);
    fireEvent.keyDown(splitter(), { key: "ArrowLeft" });

    expect(pane()).toBe("254px");
  });

  it("steps with the arrow keys and resets on double click", () => {
    const onWidthChange = vi.fn();
    render(<Chart treePanel={{ onWidthChange }} />);

    fireEvent.keyDown(splitter(), { key: "ArrowRight" });
    fireEvent.keyDown(splitter(), { key: "ArrowRight" });
    fireEvent.keyDown(splitter(), { key: "ArrowLeft" });
    fireEvent.keyDown(splitter(), { key: "Enter" });
    expect(pane()).toBe("304px");
    expect(splitter()).toHaveAttribute("aria-valuenow", "304");
    fireEvent.doubleClick(splitter());

    expect(pane()).toBe("288px");
    expect(onWidthChange.mock.calls).toEqual([[304], [320], [304], [288]]);
  });

  it("yields to keep the timeline usable as the container narrows", () => {
    render(<Chart />);

    size.body = 300;
    resize();
    expect(pane()).toBe("99px");
    expect(splitter()).toHaveAttribute("aria-valuemin", "99");
    size.body = 150;
    resize();
    expect(pane()).toBe("0px");
    size.body = 0;
    resize();
    expect(pane()).toBe("288px");
  });

  it("lets go of the window when the view unmounts mid drag", () => {
    const onWidthChange = vi.fn();
    const { unmount } = render(<Chart treePanel={{ onWidthChange }} />);
    fireEvent.pointerDown(splitter(), { ...mouse, clientX: 300 });
    fireEvent.pointerMove(window, { ...mouse, clientX: 350 });

    unmount();
    fireEvent.pointerUp(window, mouse);

    expect(document.body.style.cursor).toBe("");
    expect(document.body.style.userSelect).toBe("");
    expect(onWidthChange).not.toHaveBeenCalled();
  });
});

describe("GanttView pane scrolling", () => {
  const scrollTo = (element: HTMLElement, top: number): void => {
    element.scrollTop = top;
    fireEvent.scroll(element);
  };

  it("mirrors vertical scrolling between the panes, and only that", () => {
    render(<Chart />);

    scrollTo(tree(), 50);
    expect(timeline().scrollTop).toBe(50);
    scrollTo(timeline(), 80);
    expect(tree().scrollTop).toBe(80);
    // a horizontal scroll must not replay the source's stale scrollTop
    tree().scrollTop = 10;
    fireEvent.scroll(timeline());
    expect(tree().scrollTop).toBe(10);
  });

  it("drives both panes from one wheel", () => {
    render(<Chart />);

    expect(fireEvent.wheel(tree(), { deltaY: 30 })).toBe(false);
    expect([tree().scrollTop, timeline().scrollTop]).toEqual([30, 30]);
    fireEvent.wheel(timeline(), { deltaY: 2, deltaMode: 1 });
    expect(tree().scrollTop).toBe(62);
    fireEvent.wheel(timeline(), { deltaY: 1, deltaMode: 2 });
    expect(tree().scrollTop).toBe(262);
    fireEvent.wheel(timeline(), { deltaY: 5000 });
    expect(tree().scrollTop).toBe(400);
  });

  it("leaves zoom gestures, sideways wheels and short content alone", () => {
    render(<Chart wheelZoom={false} />);

    fireEvent.wheel(tree(), { deltaY: 30, ctrlKey: true });
    fireEvent.wheel(tree(), { deltaY: 30, metaKey: true });
    fireEvent.wheel(tree(), { deltaY: 1, deltaX: 30 });
    size.content = 100;
    expect(fireEvent.wheel(tree(), { deltaY: 30 })).toBe(true);

    expect(timeline().scrollTop).toBe(0);
  });

  it("forwards the wheel from the native tree to the timeline", () => {
    const { unmount } = render(<Chart scrollbars="native" />);
    const nativeTree = tree();

    fireEvent.wheel(nativeTree, { deltaY: 30, ctrlKey: true });
    fireEvent.wheel(nativeTree, { deltaY: 30, metaKey: true });
    fireEvent.wheel(nativeTree, { deltaY: 1, deltaX: 30 });
    expect(timeline().scrollTop).toBe(0);
    fireEvent.wheel(nativeTree, { deltaY: 30 });
    fireEvent.wheel(nativeTree, { deltaY: 1, deltaMode: 1 });
    expect(timeline().scrollTop).toBe(46);

    unmount();
    fireEvent.wheel(nativeTree, { deltaY: 30 });
    expect(nativeTree.scrollTop).toBe(0);
  });

  it("highlights the hovered row in both panes", () => {
    render(<Chart />);
    const hovered = (): (string | null)[] =>
      [...document.querySelectorAll("[data-hover]")].map((el) => el.getAttribute("data-gantt-row-id"));

    fireEvent.pointerOver(screen.getByText("Project brief"));
    fireEvent.pointerOver(screen.getByText("Project brief"));
    expect(hovered()).toEqual(["brief", "brief"]);
    fireEvent.pointerOver(track("scope"));
    expect(hovered()).toEqual(["scope", "scope"]);
    // browsers may target the text node itself
    const text = screen.getByText("Project brief").firstChild;
    if (text) fireEvent.pointerOver(text);
    expect(hovered()).toEqual([]);
    fireEvent.pointerOver(track("brief"));
    fireEvent.pointerLeave(splitter().parentElement ?? document.body);

    expect(hovered()).toEqual([]);
  });
});

describe("GanttView opening position", () => {
  const centred = (fraction: number): number => fraction * size.track - size.view / 2;
  const fraction = (iso: string): number => {
    const axis = query("[data-gantt-axis]");
    const end = Number(axis.dataset.ganttRangeEnd);
    return (at(iso).getTime() - rangeStart()) / (end - rangeStart());
  };

  it.each<[string, "anchor" | Date, string]>([
    ["anchor", "anchor", "2026-03-18"],
    ["a given instant", at("2026-03-25"), "2026-03-25"],
  ])("centres the %s", (_, initialCenter, iso) => {
    render(<Chart initialCenter={initialCenter} />);

    expect(timeline().scrollLeft).toBeCloseTo(centred(fraction(iso)));
  });

  it.each([
    ["now when the period holds it", "2026-03-25", "2026-03-25"],
    ["the anchor when now is later", "2026-09-01", "2026-03-18"],
    ["the anchor when now is earlier", "2025-09-01", "2026-03-18"],
  ])("centres %s", (_, now, expected) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(at(now));
    render(<Chart initialCenter="now" />);

    expect(timeline().scrollLeft).toBeCloseTo(centred(fraction(expected)));
  });

  it("mirrors the position right to left", () => {
    rightToLeft();
    render(<Chart />);

    expect(timeline().scrollLeft).toBeCloseTo(-centred(fraction("2026-03-18")));
  });

  it("leaves a track that fits where it is", () => {
    size.track = 300;
    render(<Chart />);

    expect(timeline().scrollLeft).toBe(0);
  });

  it("waits for a hidden viewport to get a size", () => {
    size.view = 0;
    render(<Chart />);
    resize();
    expect(timeline().scrollLeft).toBe(0);

    size.view = 400;
    resize();

    expect(timeline().scrollLeft).toBeCloseTo(centred(fraction("2026-03-18")));
  });

  it("stops waiting when unmounted", () => {
    size.view = 0;
    const { unmount } = render(<Chart />);
    unmount();
    size.view = 400;

    expect(resize).not.toThrow();
  });
});

describe("GanttView infinite scroll", () => {
  const user = (): void => {
    fireEvent.keyDown(timeline(), { key: "ArrowLeft" });
  };
  const scrollAt = (left: number): void => {
    timeline().scrollLeft = left;
    fireEvent.scroll(timeline());
  };

  it("buffers a period on each side before centring", () => {
    render(<Chart />);
    const single = rangeStart();
    const { unmount } = render(<Chart infiniteScroll />);

    const buffered = instances.at(-1)?.getState().visibleRange.start.getTime();
    expect(buffered).toBeLessThan(single);
    unmount();
  });

  it("grows the range when the user scrolls near either edge", () => {
    render(<Chart infiniteScroll />);
    const extend = vi.spyOn(gantt().internals, "extendRange");

    user();
    scrollAt(100);
    const before = rangeStart();
    scrollAt(size.track - size.view - 100);

    expect(extend.mock.calls).toEqual([["before"], ["after"]]);
    expect(before).toBeLessThan(at("2026-02-01").getTime());
  });

  it("ignores scrolls the user did not make, mid track, or on a track that fits", () => {
    render(<Chart infiniteScroll />);
    const extend = vi.spyOn(gantt().internals, "extendRange");

    scrollAt(0);
    user();
    scrollAt(300);
    size.track = 405;
    scrollAt(0);
    fireEvent.wheel(timeline(), { deltaX: -10 });

    expect(extend).not.toHaveBeenCalled();
  });

  it("grows on a sideways wheel when parked on an edge", () => {
    render(<Chart infiniteScroll />);
    const extend = vi.spyOn(gantt().internals, "extendRange");

    timeline().scrollLeft = 0;
    fireEvent.wheel(timeline(), { deltaX: -10, ctrlKey: true });
    fireEvent.wheel(timeline(), { deltaX: -10, metaKey: true });
    fireEvent.wheel(timeline(), { deltaY: 10 });
    fireEvent.wheel(timeline(), { deltaX: 10 });
    expect(extend).not.toHaveBeenCalled();
    fireEvent.wheel(timeline(), { deltaX: -10 });
    timeline().scrollLeft = size.track - size.view;
    fireEvent.wheel(timeline(), { deltaX: -10 });
    fireEvent.wheel(timeline(), { deltaX: 10 });

    expect(extend.mock.calls).toEqual([["before"], ["after"]]);
  });

  it("reads the sideways wheel the other way right to left", () => {
    rightToLeft();
    render(<Chart infiniteScroll />);
    const extend = vi.spyOn(gantt().internals, "extendRange");

    timeline().scrollLeft = 0;
    fireEvent.wheel(timeline(), { deltaX: 10 });

    expect(extend).toHaveBeenCalledExactlyOnceWith("before");
  });

  it("tries again after a refused extension", () => {
    render(<Chart infiniteScroll />);
    const extend = vi.spyOn(gantt().internals, "extendRange").mockReturnValue(false);

    user();
    scrollAt(0);
    scrollAt(10);

    expect(extend).toHaveBeenCalledTimes(2);
  });

  it("counts a press on the header or scrollbar as intent, not on a bar", () => {
    render(<Chart infiniteScroll />);
    const extend = vi.spyOn(gantt().internals, "extendRange").mockReturnValue(false);
    let now = 10_000;
    vi.spyOn(performance, "now").mockImplementation(() => now);

    fireEvent.pointerDown(screen.getByRole("button", { name: /^Task 1,/ }));
    fireEvent.wheel(timeline(), { deltaY: 1, ctrlKey: true });
    fireEvent.wheel(timeline(), { deltaY: 1, metaKey: true });
    scrollAt(0);
    expect(extend).not.toHaveBeenCalled();
    fireEvent.pointerDown(slot("gantt-timeline-header"));
    scrollAt(0);
    now += 5000;
    fireEvent.touchStart(timeline());
    scrollAt(0);
    now += 5000;
    fireEvent.wheel(timeline(), { deltaY: 1 });
    scrollAt(0);

    expect(extend).toHaveBeenCalledTimes(3);
  });

  it("holds further growth until the new range has been seated", () => {
    render(<Chart infiniteScroll />);
    const extend = vi.spyOn(gantt().internals, "extendRange");
    size.view = 0;
    fireEvent.keyDown(timeline(), { key: "ArrowLeft" });

    scrollAt(0);
    scrollAt(0);

    expect(extend).toHaveBeenCalledOnce();
  });

  it("keeps the position the user chose when the window slides", () => {
    const onDateChange = vi.fn();
    render(<Chart infiniteScroll maxRangeWindow={1} onDateChange={onDateChange} />);
    user();

    scrollAt(0);
    scrollAt(0);

    expect(onDateChange).toHaveBeenCalled();
    // restored to the instant that was at the left edge, not centred again
    expect(timeline().scrollLeft).toBeLessThan(size.track / 2);
  });
});

describe("GanttView viewport centre", () => {
  it.each<GanttScale>(["day", "week", "month", "quarter", "year"])("reports the %s under the middle", (scale) => {
    render(<Chart defaultScale={scale} />);
    flushFrames();

    fireEvent.scroll(timeline());
    fireEvent.scroll(timeline());
    flushFrames();

    const axis = query("[data-gantt-axis]");
    const middle = (timeline().scrollLeft + size.view / 2) / size.track;
    const expected = rangeStart() + middle * (Number(axis.dataset.ganttRangeEnd) - rangeStart());
    expect(gantt().getState().viewportCenter?.getTime()).toBeCloseTo(expected, -8);
  });

  it("follows the middle into another period and drops a pending report on unmount", () => {
    const { unmount } = render(<Chart defaultScale="week" infiniteScroll />);
    flushFrames();
    const first = gantt().getState().viewportCenter;
    fireEvent.scroll(timeline());
    flushFrames();
    expect(gantt().getState().viewportCenter).toBe(first);

    timeline().scrollLeft = 0;
    fireEvent.scroll(timeline());
    flushFrames();
    expect(gantt().getState().viewportCenter).not.toEqual(first);
    fireEvent.scroll(timeline());
    unmount();

    expect(frames.size).toBe(0);
  });
});

describe("GanttView zoom", () => {
  const zoomIn = (): HTMLElement => screen.getByRole("button", { name: "Zoom in" });
  const zoomOut = (): HTMLElement => screen.getByRole("button", { name: "Zoom out" });
  const trackWidth = (): string => slot("gantt-timeline-header").style.minWidth;
  /** The fraction of the track under `offset` pixels into the viewport. */
  const under = (offset: number): number => (timeline().scrollLeft + offset) / size.track;

  it("steps in and out around the centre, stopping at the limits", () => {
    const onZoomChange = vi.fn();
    render(<Chart zoomRange={{ min: 1, max: 1.5, step: 0.5 }} onZoomChange={onZoomChange} />);
    const centre = under(200);
    expect(zoomOut()).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(zoomOut());

    fireEvent.click(zoomIn());
    expect(trackWidth()).toBe("186rem");
    expect(under(200)).toBeCloseTo(centre);
    fireEvent.click(zoomIn());
    fireEvent.click(zoomOut());

    expect(onZoomChange.mock.calls).toEqual([[1.5], [1]]);
  });

  it("steps by a quarter from the default zoom", () => {
    const onZoomChange = vi.fn();
    render(<Chart defaultZoom={2} onZoomChange={onZoomChange} />);

    fireEvent.click(zoomIn());
    fireEvent.click(zoomOut());

    expect(onZoomChange.mock.calls).toEqual([[2.25], [2]]);
  });

  it("proposes a controlled zoom and keeps the centre when the parent adopts it", () => {
    const onZoomChange = vi.fn();
    const { rerender } = render(<Chart zoom={1} onZoomChange={onZoomChange} />);
    flushFrames();
    const centre = under(200);

    fireEvent.click(zoomIn());
    fireEvent.click(zoomOut());
    expect(trackWidth()).toBe("124rem");
    size.track = 2000;
    rerender(<Chart zoom={2} onZoomChange={onZoomChange} />);

    expect(onZoomChange.mock.calls).toEqual([[1.25], [0.75]]);
    expect(under(200)).toBeCloseTo(centre);
  });

  it("seats the view once a hidden pane is measured, giving up eventually", () => {
    render(<Chart />);
    size.view = 0;
    fireEvent.click(zoomIn());
    expect(frames.size).toBeGreaterThan(0);
    const left = timeline().scrollLeft;

    size.view = 400;
    flushFrames();
    expect(timeline().scrollLeft).not.toBe(left);

    size.view = 0;
    fireEvent.click(zoomIn());
    for (let attempt = 0; attempt < 25; attempt += 1) flushFrames();
    expect(frames.size).toBe(0);
  });

  it("drops a pending seat on unmount", () => {
    const { unmount } = render(<Chart />);
    flushFrames();
    size.view = 0;
    fireEvent.click(zoomIn());

    unmount();

    expect(frames.size).toBe(0);
  });

  it.each([
    ["ctrl", { ctrlKey: true }],
    ["meta", { metaKey: true }],
  ])("zooms with %s and the wheel around the pointer", (_, modifier) => {
    render(<Chart />);
    rects.push((el) => (el === timeline() ? { left: 0, width: size.view } : null));
    const pointed = under(100);

    expect(fireEvent.wheel(timeline(), { deltaY: -100, clientX: 100, ...modifier })).toBe(false);

    expect(trackWidth()).not.toBe("124rem");
    expect(under(100)).toBeCloseTo(pointed);
  });

  it("scales line and page deltas, and hands the gesture back at a limit", () => {
    const onZoomChange = vi.fn();
    render(<Chart onZoomChange={onZoomChange} />);
    // short content, so the pane sync leaves plain wheels alone
    size.content = 100;
    const wheel = (deltaY: number, deltaMode: number): boolean =>
      fireEvent.wheel(timeline(), { deltaY, deltaMode, ctrlKey: true });

    wheel(-1, 1);
    wheel(1, 2);
    wheel(100_000, 0);
    expect(wheel(100, 0)).toBe(true);
    expect(fireEvent.wheel(timeline(), { deltaY: 100 })).toBe(true);

    expect(onZoomChange.mock.calls).toEqual([[1.0325], [0.5]]);
  });

  it("proposes a controlled zoom from the wheel", () => {
    const onZoomChange = vi.fn();
    render(<Chart zoom={1} onZoomChange={onZoomChange} />);

    fireEvent.wheel(timeline(), { deltaY: -100, ctrlKey: true });

    expect(onZoomChange).toHaveBeenCalledOnce();
    expect(trackWidth()).toBe("124rem");
  });

  it("can leave the wheel to the browser", () => {
    render(<Chart wheelZoom={false} />);

    expect(fireEvent.wheel(timeline(), { deltaY: -100, ctrlKey: true })).toBe(true);
    expect(trackWidth()).toBe("124rem");
  });
});

describe("GanttView header pan", () => {
  const header = (): HTMLElement => slot("gantt-timeline-header");

  it("pans once the pointer has travelled, then lets go", () => {
    render(<Chart />);
    const left = timeline().scrollLeft;

    fireEvent.pointerDown(header(), { ...mouse, clientX: 500 });
    fireEvent.pointerMove(window, { ...mouse, clientX: 498 });
    expect(timeline().scrollLeft).toBe(left);
    fireEvent.pointerMove(window, { ...mouse, pointerId: 2, clientX: 400 });
    fireEvent.pointerUp(window, { ...mouse, pointerId: 2 });
    fireEvent.pointerMove(window, { ...mouse, clientX: 450 });
    expect(timeline().scrollLeft).toBe(left + 50);
    expect(document.body.style.cursor).toBe("grabbing");
    fireEvent.pointerMove(window, { ...mouse, clientX: 499 });
    expect(timeline().scrollLeft).toBe(left + 1);
    fireEvent.pointerUp(window, mouse);

    expect(document.body.style.cursor).toBe("");
  });

  it("treats a still press as no pan and ignores other buttons", () => {
    render(<Chart />);
    const left = timeline().scrollLeft;

    fireEvent.pointerDown(header(), { ...mouse, clientX: 500 });
    fireEvent.pointerCancel(window, mouse);
    fireEvent.pointerDown(header(), { ...mouse, button: 1, clientX: 500 });
    fireEvent.pointerMove(window, { ...mouse, clientX: 400 });

    expect(timeline().scrollLeft).toBe(left);
  });

  it("restores the cursor when unmounted mid pan", () => {
    const { unmount } = render(<Chart />);
    fireEvent.pointerDown(header(), { ...mouse, clientX: 500 });
    fireEvent.pointerMove(window, { ...mouse, clientX: 400 });

    unmount();

    expect(document.body.style.cursor).toBe("");
    expect(document.body.style.userSelect).toBe("");
  });
});

describe("GanttView row reorder", () => {
  const tasks: GanttResource[] = [
    { id: "a", title: "Alpha" },
    { id: "group", title: "Group", children: [{ id: "child", title: "Child" }] },
  ];
  /** Rows are 40px each from y=100, in a pane from y=100 to y=400. */
  const layOut = (): void => {
    rects.push((el) => {
      if (el.getAttribute("data-slot") === "gantt-tree-pane") return { top: 100, height: 300 };
      const rows = [...document.querySelectorAll('[data-slot="gantt-row-group"][data-gantt-row-id]')];
      const index = rows.indexOf(el);
      return index < 0 ? null : { left: 8, top: 100 + index * 40 };
    });
  };
  const grip = (title: string): HTMLElement => {
    const row = screen.getByText(title).closest<HTMLElement>('[data-slot="gantt-row-group"]');
    return query('[data-slot="gantt-row-grip"]', row ?? document);
  };
  const lift = (title: string, clientY: number): void => {
    fireEvent.pointerDown(grip(title), { ...mouse, clientY });
  };
  const moveTo = (clientY: number): void => {
    fireEvent.pointerMove(window, { ...mouse, clientY });
  };
  const drop = (): void => {
    fireEvent.pointerUp(window, mouse);
  };
  const indicator = (): HTMLElement | null => document.querySelector('[data-slot="gantt-reorder-indicator"]');

  const start = (props: GanttProps = {}): ((proposal: GanttResourceReorder) => void) => {
    const onResourceReorder = vi.fn<(proposal: GanttResourceReorder) => void>();
    render(<Chart resources={tasks} defaultEvents={[]} onResourceReorder={onResourceReorder} {...props} />);
    layOut();
    return onResourceReorder;
  };

  it("carries the row, shows where it lands and commits the move", () => {
    const onResourceReorder = start();

    lift("Alpha", 110);
    const overlay = slot("gantt-drag-overlay");
    expect(overlay).toHaveTextContent("Alpha");
    expect(overlay.style.top).toBe("100px");
    moveTo(1000);
    expect(overlay.style.top).toBe("360px");
    expect(indicator()?.style.top).toBe("116px");
    expect(query('[data-gantt-row-id="a"]', slot("gantt-tree-pane"))).toHaveClass("opacity-50");
    drop();

    expect(onResourceReorder).toHaveBeenCalledWith(expect.objectContaining({ resourceId: "a", parentId: "group", index: 1 }));
    expect(indicator()).not.toBeInTheDocument();
    expect(maybe("gantt-drag-overlay")).not.toBeInTheDocument();
    expect(slot("gantt-announcer")).toHaveTextContent("Alpha: Reorder");
    expect(document.body.style.cursor).toBe("");
  });

  it("keeps the grip gutter on the add-task button", () => {
    start({ displayCreateTaskHint: true, onCreateTask: vi.fn() });

    expect(slot("gantt-create-task").querySelector('[aria-hidden="true"].w-3\\.5')).toBeInTheDocument();
  });

  it("drops a child at the root when released above a root row", () => {
    const onResourceReorder = start();

    lift("Child", 190);
    moveTo(105);
    drop();

    expect(onResourceReorder).toHaveBeenCalledWith(expect.objectContaining({ resourceId: "child", parentId: null, index: 0 }));
  });

  it("refuses to drop a group into itself", () => {
    const onResourceReorder = start();
    const onReject = vi.fn();

    lift("Group", 150);
    moveTo(185);
    expect(indicator()).toHaveAttribute("data-invalid", "true");
    expect(document.body.style.cursor).toBe("not-allowed");
    drop();

    expect(onResourceReorder).not.toHaveBeenCalled();
    expect(onReject).not.toHaveBeenCalled();
  });

  it("reports a vetoed position instead of committing", () => {
    const onResourceReorderReject = vi.fn();
    const onResourceReorder = start({ canReorderResource: () => false, onResourceReorderReject });

    lift("Alpha", 110);
    moveTo(1000);
    moveTo(1001);
    drop();

    expect(onResourceReorder).not.toHaveBeenCalled();
    expect(onResourceReorderReject).toHaveBeenCalledWith(expect.objectContaining({ resourceId: "a" }));
  });

  it.each([
    ["Escape", () => fireEvent.keyDown(window, { key: "Escape" })],
    ["pointer cancel", () => fireEvent.pointerCancel(window, mouse)],
  ])("abandons the move on %s", (_, cancel) => {
    const onResourceReorder = start();
    lift("Alpha", 110);
    moveTo(1000);

    fireEvent.pointerMove(window, { ...mouse, pointerId: 2, clientY: 0 });
    fireEvent.pointerUp(window, { ...mouse, pointerId: 2 });
    fireEvent.pointerCancel(window, { ...mouse, pointerId: 2 });
    fireEvent.keyDown(window, { key: "a" });
    expect(indicator()).toBeInTheDocument();
    cancel();
    drop();

    expect(onResourceReorder).not.toHaveBeenCalled();
    expect(maybe("gantt-drag-overlay")).not.toBeInTheDocument();
  });

  it("does nothing on a release without movement or another button", () => {
    const onResourceReorder = start();

    fireEvent.pointerDown(grip("Alpha"), { ...mouse, button: 2 });
    expect(maybe("gantt-drag-overlay")).not.toBeInTheDocument();
    fireEvent.click(grip("Alpha"));
    lift("Alpha", 110);
    drop();

    expect(onResourceReorder).not.toHaveBeenCalled();
  });

  it("removes the carried row when unmounted mid move", () => {
    const onResourceReorder = vi.fn();
    const { unmount } = render(<Chart resources={tasks} onResourceReorder={onResourceReorder} />);
    lift("Alpha", 110);

    unmount();

    expect(maybe("gantt-drag-overlay")).not.toBeInTheDocument();
    expect(document.body.style.cursor).toBe("");
  });

  it("works without a marked root to copy type from", () => {
    start({ "aria-label": "chart" });
    slot("gantt").removeAttribute("data-slot");

    lift("Alpha", 110);
    moveTo(1000);
    drop();

    expect(maybe("gantt-drag-overlay")).not.toBeInTheDocument();
  });
});

describe("GanttView off-screen chips", () => {
  const far: GanttEvent[] = [
    event("1", "brief", "2026-03-02", "2026-03-04", { color: "teal" }),
    event("2", "scope", "2026-03-28", "2026-03-30"),
  ];
  /** Rows sit below a 60px header; the zoom control covers `zoomTop` to `zoomTop + 40`. */
  const layOut = (zoomTop: number): void => {
    rects.push((el) => {
      const slotName = el.getAttribute("data-slot");
      if (slotName === "gantt-timeline-pane") return { height: 300 };
      if (slotName === "gantt-timeline-header") return { height: 60 };
      if (slotName === "gantt-zoom") return { top: zoomTop };
      const id = el.getAttribute("data-gantt-resource");
      if (id === "brief") return { top: 80 };
      if (id === "scope") return { top: 160 };
      return id ? { top: 400 } : null;
    });
  };
  const chips = (): (string | null)[] =>
    [...document.querySelectorAll('[data-slot="gantt-offscreen-chip"]')].map((el) => el.getAttribute("data-side"));
  const scrollAt = (left: number): void => {
    timeline().scrollLeft = left;
    fireEvent.scroll(timeline());
    fireEvent.scroll(timeline());
    flushFrames();
  };
  const shift = (): string => slot("gantt-zoom").style.getPropertyValue("--gantt-zoom-shift");

  it("points at bars outside the view and jumps to them", () => {
    render(<Chart defaultEvents={far} />);
    layOut(160);
    const jumps = vi.spyOn(Element.prototype, "scrollTo");

    scrollAt(350);
    expect(chips()).toEqual(["start", "end"]);
    expect(shift()).toBe("28px");
    scrollAt(350);
    fireEvent.click(screen.getByRole("button", { name: 'Scroll to "Task 1"' }));
    fireEvent.click(screen.getByRole("button", { name: 'Scroll to "Task 2"' }));

    expect(jumps).toHaveBeenCalledTimes(2);
    expect(jumps).toHaveBeenNthCalledWith(1, expect.objectContaining({ behavior: "smooth" }));
    expect(screen.getByRole("button", { name: /^Task 2,/ })).toHaveFocus();
  });

  it("jumps the other way right to left", () => {
    render(<Chart defaultEvents={far} />);
    layOut(0);
    const jumps = vi.spyOn(Element.prototype, "scrollTo");
    scrollAt(-350);
    timeline().style.direction = "rtl";

    fireEvent.click(screen.getByRole("button", { name: 'Scroll to "Task 2"' }));

    expect(jumps).toHaveBeenCalledWith({ left: expect.any(Number), behavior: "smooth" });
    expect(shift()).toBe("0px");
  });

  it("has none while every bar is in view, or its row is hidden under the header", () => {
    size.view = 1000;
    render(<Chart defaultEvents={far} />);
    layOut(0);
    scrollAt(0);
    expect(chips()).toEqual([]);

    size.view = 400;
    rects.unshift((el) => (el.getAttribute("data-gantt-resource") === "brief" ? { top: 0 } : null));
    scrollAt(350);

    expect(chips()).toEqual(["end"]);
  });

  it("works without the zoom control and names the start day", async () => {
    render(<Chart defaultEvents={far} zoomControl={false} />);
    layOut(0);
    scrollAt(350);

    act(() => screen.getByRole("button", { name: 'Scroll to "Task 1"' }).focus());

    expect(await screen.findByText("Mar 2, 2026")).toBeInTheDocument();
  });

  it("cancels a pending measure and releases the zoom control on unmount", () => {
    const { rerender, unmount } = render(<Chart defaultEvents={far} />);
    layOut(160);
    scrollAt(350);
    const zoom = slot("gantt-zoom");

    rerender(<Chart defaultEvents={far} offscreenIndicators={false} />);
    expect(zoom.style.getPropertyValue("--gantt-zoom-shift")).toBe("");
    rerender(<Chart defaultEvents={far} />);
    unmount();

    expect(frames.size).toBe(0);
  });
});

describe("GanttView empty track", () => {
  const layOut = (): void => {
    rects.push((el) => (el.hasAttribute("data-gantt-row") ? { left: 0, width: 1000 } : null));
  };
  const hint = (): Element | null => maybe("gantt-schedule-hint");
  const hover = (id: string, clientX: number): void => {
    fireEvent.pointerMove(track(id), { ...mouse, clientX });
  };
  /** The day `clientX` falls on in the 31 day month. */
  const day = (clientX: number): Date => new Date(at("2026-03-01").getTime() + Math.floor((clientX / 1000) * 31) * 86_400_000);

  const start = (props: GanttProps = {}): void => {
    render(<Chart displayScheduleHint {...props} />);
    layOut();
  };

  it("offers the unit under the pointer and books it from the tile", () => {
    const onSlotClick = vi.fn();
    start({ onSlotClick });

    hover("brief", 100);
    hover("brief", 101);
    expect(hint()).toHaveTextContent("Click to add a schedule");
    expect(track("brief")).toHaveClass("cursor-crosshair");
    expect(track("brief").style.getPropertyValue("--gantt-hint-x")).toBe("101px");
    expect(slot("gantt-schedule-hint-bubble")).toHaveClass("top-full");
    const tile = slot("gantt-schedule-hint-tile");
    fireEvent.pointerDown(tile, mouse);
    fireEvent.click(tile);

    expect(onSlotClick).toHaveBeenCalledWith({ date: day(100), allDay: false, resourceId: "brief" }, expect.anything());
    expect(hint()).not.toBeInTheDocument();
  });

  it("books a slot when there is no click handler, and puts lower bubbles above", () => {
    const onSelectSlot = vi.fn();
    start({ onSelectSlot, parentScheduling: true });

    hover("scope", 995);
    expect(slot("gantt-schedule-hint-bubble")).toHaveClass("bottom-full");
    fireEvent.click(slot("gantt-schedule-hint-tile"));

    // the last unit ends where the range does
    expect(onSelectSlot).toHaveBeenCalledWith(
      expect.objectContaining({ start: day(995), end: at("2026-04-01"), resourceId: "scope" }),
    );
  });

  it("draws the consumer hint", () => {
    start({
      onSlotClick: vi.fn(),
      renderScheduleHint: ({ resource }) => <b>{`add to ${resource.id}`}</b>,
    });

    hover("brief", 100);

    expect(screen.getByText("add to brief")).toBeInTheDocument();
  });

  it("withdraws over a bar, on leave, for touch and during a gesture", () => {
    start({ onSlotClick: vi.fn() });
    const show = (): void => {
      hover("brief", 100);
      expect(hint()).toBeInTheDocument();
    };

    show();
    fireEvent.pointerMove(screen.getByRole("button", { name: /^Task 1,/ }), mouse);
    expect(hint()).not.toBeInTheDocument();
    fireEvent.pointerMove(screen.getByRole("button", { name: /^Task 1,/ }), mouse);
    show();
    fireEvent.pointerLeave(track("brief"));
    fireEvent.pointerLeave(track("brief"));
    expect(hint()).not.toBeInTheDocument();
    show();
    fireEvent.pointerMove(track("brief"), { ...mouse, pointerType: "touch" });
    expect(hint()).not.toBeInTheDocument();
    show();
    act(() =>
      gantt().internals.setSlotDraft({
        start: at("2026-03-02"),
        end: at("2026-03-03"),
        allDay: false,
      }),
    );
    expect(hint()).not.toBeInTheDocument();
    hover("brief", 100);
    act(() => gantt().internals.setSlotDraft(null));

    expect(hint()).not.toBeInTheDocument();
  });

  it("respects a veto and hides when the hovered track is booked", () => {
    start({
      onSlotClick: vi.fn(),
      canSelectSlot: ({ start: from }) => from.getTime() !== day(100).getTime(),
    });

    hover("brief", 100);
    expect(hint()).not.toBeInTheDocument();
    hover("brief", 500);
    expect(hint()).toBeInTheDocument();
    // under Task 1, on the only lane
    hover("brief", 300);
    expect(hint()).not.toBeInTheDocument();
  });

  it("measures from the right edge right to left, and survives an unmeasured track", () => {
    const onSlotClick = vi.fn();
    start({ onSlotClick });
    track("brief").style.direction = "rtl";

    hover("brief", 900);
    fireEvent.click(slot("gantt-schedule-hint-tile"));
    expect(onSlotClick).toHaveBeenLastCalledWith(expect.objectContaining({ date: day(100) }), expect.anything());

    rects.unshift((el) => (el.hasAttribute("data-gantt-row") ? { width: 0 } : null));
    hover("brief", 900);
    fireEvent.click(slot("gantt-schedule-hint-tile"));
    expect(onSlotClick).toHaveBeenLastCalledWith(expect.objectContaining({ date: day(0) }), expect.anything());
  });

  it("keeps to the one track in single mode", () => {
    start({ onSlotClick: vi.fn(), scheduleMode: "single" });

    hover("brief", 700);

    expect(hint()).toHaveStyle({ top: "20px" });
  });

  it("is absent on group rows", () => {
    start({ onSlotClick: vi.fn() });
    hover("plan", 100);
    expect(hint()).not.toBeInTheDocument();
  });

  it("creates from a plain click when drag-create owns the press", () => {
    const onSlotClick = vi.fn();
    const onSelectSlot = vi.fn();
    start({ dragCreate: true, onSlotClick, onSelectSlot });

    hover("brief", 700);
    expect(hint()).toHaveTextContent("Click or drag to add a schedule");
    fireEvent.click(track("brief"), { clientX: 700 });

    expect(onSlotClick).toHaveBeenCalledOnce();
    expect(hint()).not.toBeInTheDocument();
  });

  it.each([
    ["drag-create is off", { onSlotClick: vi.fn() }, "brief"],
    ["the row is a group", { dragCreate: true, onSlotClick: vi.fn() }, "plan"],
    ["nothing handles it", { dragCreate: true }, "brief"],
    ["slots are not selectable", { dragCreate: true, interactions: { selectSlot: false } }, "brief"],
    ["the slot is vetoed", { dragCreate: true, onSelectSlot: vi.fn(), canSelectSlot: () => false }, "brief"],
  ])("ignores a click when %s", (_, props, id) => {
    start(props);

    fireEvent.click(track(id), { clientX: 700 });
    fireEvent.click(screen.getByRole("button", { name: /^Task 1,/ }));

    expect(gantt().getState().selection.slot).toBeNull();
  });

  it("ignores the click that ends a drag", () => {
    const onSlotClick = vi.fn();
    start({ dragCreate: true, onSlotClick, onSelectSlot: vi.fn() });
    let now = 100;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    hover("brief", 700);
    const tile = slot("gantt-schedule-hint-tile");
    // a pan ends a gesture
    fireEvent.pointerDown(slot("gantt-timeline-header"), { ...mouse, clientX: 0 });
    fireEvent.pointerMove(window, { ...mouse, clientX: 50 });
    fireEvent.pointerUp(window, mouse);
    hover("brief", 700);

    fireEvent.click(track("brief"), { clientX: 700 });
    fireEvent.click(slot("gantt-schedule-hint-tile"));
    expect(onSlotClick).not.toHaveBeenCalled();
    now += 1000;
    fireEvent.click(track("brief"), { clientX: 700 });

    expect(onSlotClick).toHaveBeenCalledOnce();
    expect(tile).not.toBeInTheDocument();
  });

  it("paints a range by dragging the track or the tile", () => {
    const onSelectSlot = vi.fn();
    start({ dragCreate: true, onSelectSlot });
    const drag = (from: HTMLElement): void => {
      fireEvent.pointerDown(from, { ...mouse, clientX: 700 });
      fireEvent.pointerMove(window, { ...mouse, clientX: 800 });
      expect(maybe("gantt-slot-draft")).toBeInTheDocument();
      fireEvent.pointerUp(window, { ...mouse, clientX: 800 });
    };
    rects.unshift((el) => (el.hasAttribute("data-gantt-axis") ? { left: 0, width: 1000 } : null));

    drag(track("brief"));
    hover("brief", 700);
    drag(slot("gantt-schedule-hint-tile"));

    expect(onSelectSlot).toHaveBeenCalledTimes(2);
  });

  it("ends a painted day at midnight on the day the clocks change", () => {
    const onSelectSlot = vi.fn();
    start({ dragCreate: true, onSelectSlot, timeZone: "Europe/London" });
    rects.unshift((el) => (el.hasAttribute("data-gantt-axis") ? { left: 0, width: 1000 } : null));

    // 29 March is 23 hours long in London
    fireEvent.pointerDown(track("brief"), { ...mouse, clientX: 910 });
    fireEvent.pointerMove(window, { ...mouse, clientX: 920 });
    fireEvent.pointerUp(window, { ...mouse, clientX: 920 });

    expect(onSelectSlot).toHaveBeenCalledWith(expect.objectContaining({ start: at("2026-03-29"), end: at("2026-03-29T23:00") }));
  });

  it.each([
    ["another button", { onSelectSlot: vi.fn() }, "brief", { button: 2 }],
    ["a group row", { onSelectSlot: vi.fn() }, "plan", {}],
    ["unselectable slots", { onSelectSlot: vi.fn(), interactions: { selectSlot: false } }, "brief", {}],
    ["no handler", {}, "brief", {}],
    ["a vetoed slot", { onSelectSlot: vi.fn(), canSelectSlot: () => false }, "brief", {}],
  ])("starts no drag-create for %s", (_, props, id, press) => {
    start({ dragCreate: true, ...props });

    fireEvent.pointerDown(track(id), { ...mouse, clientX: 700, ...press });
    fireEvent.pointerMove(window, { ...mouse, clientX: 800 });
    fireEvent.pointerUp(window, mouse);

    expect(maybe("gantt-slot-draft")).not.toBeInTheDocument();
  });
});

describe("GanttView gesture overlays", () => {
  const draft = (id: string, from: string, to: string): void => {
    act(() =>
      gantt().internals.setSlotDraft({
        start: at(from),
        end: at(to),
        allDay: false,
        resourceId: id,
      }),
    );
  };
  const state = (more: Partial<GanttDragState<object>> = {}): GanttDragState<object> => {
    const occurrence = gantt()
      .api.getOccurrences()
      .find((item) => item.eventId === "1");
    if (!occurrence) throw new Error("no occurrence");
    return {
      kind: "move",
      occurrence,
      proposedStart: at("2026-03-20"),
      proposedEnd: at("2026-03-24"),
      proposedAllDay: false,
      proposedResourceId: "brief",
      valid: true,
      ...more,
    };
  };
  const drag = (more?: Partial<GanttDragState<object>> | null): void => {
    act(() => gantt().internals.setDrag(more === null ? null : state(more)));
  };

  it("reserves a lane for a drafted range and names it", () => {
    render(<Chart />);

    draft("brief", "2026-03-12", "2026-03-13");
    expect(slot("gantt-slot-draft")).toHaveAttribute("data-lane", "1");
    expect(track("brief").style.height).toBe("3.8125rem");
    expect(slot("gantt-slot-draft-label").textContent).not.toBe("");
    draft("brief", "2026-03-12", "2026-03-13");
    draft("brief", "2026-03-20", "2026-03-21");
    expect(slot("gantt-slot-draft")).toHaveAttribute("data-lane", "0");
    expect(track("brief").style.height).toBe("2.5rem");
    draft("hidden", "2026-03-12", "2026-03-13");

    expect(maybe("gantt-slot-draft")).not.toBeInTheDocument();
  });

  it("never grows a single track row", () => {
    render(<Chart scheduleMode="single" />);

    draft("brief", "2026-03-12", "2026-03-13");

    expect(slot("gantt-slot-draft")).toHaveAttribute("data-lane", "0");
    expect(track("brief").style.height).toBe("2.5rem");
  });

  it("marks where a move would land", () => {
    render(<Chart />);

    drag();
    expect(track("brief")).toHaveAttribute("data-drop-target", "valid");
    const ghost = slot("gantt-drag-ghost");
    expect(ghost).toHaveAttribute("data-kind", "move");
    expect(ghost.style.getPropertyValue("--gantt-event-color")).toBe("teal");
    expect(ghost).not.toHaveTextContent("Task 1");
    drag();
    drag({ valid: false });
    expect(track("brief")).toHaveAttribute("data-drop-target", "invalid");
    expect(slot("gantt-drag-ghost")).toHaveAttribute("data-drop-invalid", "true");
    drag({
      proposedResourceId: "scope",
      occurrence: {
        ...state().occurrence,
        key: "elsewhere",
        event: { ...state().occurrence.event, color: undefined },
      },
    });
    expect(track("scope").querySelector('[data-slot="gantt-drag-ghost"]')).toBeInTheDocument();
    drag(null);

    expect(maybe("gantt-drag-ghost")).not.toBeInTheDocument();
  });

  it("labels a resize, and shapes a milestone landing", () => {
    render(<Chart />);

    drag({ kind: "resize-end" });
    expect(slot("gantt-drag-ghost")).toHaveTextContent("Task 1");
    drag(null);
    drag({ kind: "move", proposedEnd: at("2026-03-20") });
    expect(slot("gantt-drag-ghost")).toHaveAttribute("data-milestone", "true");
    drag(null);
    drag({ proposedEnd: at("2026-03-20"), valid: false });

    expect(slot("gantt-drag-ghost").firstChild).toHaveClass("border-destructive");
  });

  it.each<[GanttDragState["kind"], string, string]>([
    ["move", "gantt-drag-overlay", "preview"],
    ["resize-end", "gantt-resize-indicator", "indicator"],
  ])("hands a %s to the consumer renderer", (kind, name, text) => {
    render(<Chart renderDragPreview={() => "preview"} renderResizeIndicator={() => "indicator"} />);
    expect(maybe(name)).not.toBeInTheDocument();

    drag({ kind });

    expect(slot(name)).toHaveTextContent(text);
    expect(slot(name)).toHaveStyle({ visibility: "hidden" });
  });

  it("has no custom layer for a gesture without a renderer", () => {
    render(<Chart renderResizeIndicator={() => "indicator"} />);

    drag();

    expect(document.querySelector("[data-custom]")).not.toBeInTheDocument();
  });

  it("re-anchors dependency arrows on the dragged bar", () => {
    render(
      <Chart
        defaultEvents={[
          event("1", "brief", "2026-03-02", "2026-03-04"),
          event("2", "scope", "2026-03-10", "2026-03-12", { dependencies: ["1"] }),
          event("3", "scope", "2026-03-20", "2026-03-22", { dependencies: ["1"] }),
        ]}
      />,
    );
    const links = (): (string | null)[] =>
      [...document.querySelectorAll('[data-slot="gantt-dependency"]')].map(
        (el) => `${el.getAttribute("data-dragging")}/${el.getAttribute("data-violated")}`,
      );

    drag({ proposedStart: at("2026-03-25"), proposedEnd: at("2026-03-27") });
    expect(links()).toEqual(["true/true", "true/true"]);
    drag({ proposedStart: at("2026-03-25"), proposedEnd: at("2026-03-27") });
    drag({ proposedStart: at("2026-03-01"), proposedEnd: at("2026-03-03") });
    expect(links()).toEqual(["true/null", "true/null"]);
    drag(null);
    expect(links()).toEqual(["null/null", "null/null"]);
    const target = gantt()
      .api.getOccurrences()
      .find((item) => item.eventId === "2");
    drag({
      occurrence: target,
      proposedResourceId: "scope",
      proposedStart: at("2026-03-01"),
      proposedEnd: at("2026-03-03"),
    });

    expect(links()).toEqual(["null/null", "true/true"]);
  });
});
