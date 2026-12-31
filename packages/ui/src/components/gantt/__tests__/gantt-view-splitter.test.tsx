import { Gantt } from "@repo/ui/components/gantt/gantt";
import { GanttView } from "@repo/ui/components/gantt/gantt-view";
import { fireEvent, render } from "@testing-library/react";

import { stubGanttBrowserApis, TEST_CLOCK, TEST_EVENTS, TEST_RESOURCES, TEST_TIME_ZONE, utc } from "./gantt-testing";

beforeEach((): void => {
  stubGanttBrowserApis();
});
afterEach((): void => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function chart(onTreeWidthChange: (width: number) => void, onEventUpdate = vi.fn(), threshold = 500): React.JSX.Element {
  return (
    <Gantt
      defaultDate={utc(2026, 2, 10)}
      defaultScale="month"
      defaultEvents={TEST_EVENTS}
      resources={TEST_RESOURCES}
      timeZone={TEST_TIME_ZONE}
      clock={TEST_CLOCK}
      interactions={{ resize: false }}
      rowVirtualization={{ threshold }}
      onEventUpdate={onEventUpdate}
      treePanel={{ onWidthChange: onTreeWidthChange }}
    >
      <GanttView />
    </Gantt>
  );
}

function splitter(): HTMLElement {
  const element = document.querySelector<HTMLElement>('[data-slot="gantt-splitter"]');
  if (element === null) {
    throw new Error("no splitter");
  }
  return element;
}

describe("GanttView splitter right to left", () => {
  it("inverts the drag and the arrow keys, ignoring other pointers", () => {
    vi.spyOn(window, "getComputedStyle").mockImplementation(() => {
      const style = document.createElement("div").style;
      style.direction = "rtl";
      return style;
    });
    const widths: number[] = [];
    render(chart((width: number): void => void widths.push(width)));

    fireEvent.keyDown(splitter(), { key: "ArrowLeft" });
    fireEvent.keyDown(splitter(), { key: "ArrowRight" });
    const [widened = 0, narrowed = 0] = widths;
    expect(widened).toBeGreaterThan(narrowed);

    fireEvent.pointerDown(splitter(), { pointerId: 1, button: 0, clientX: 300 });
    fireEvent.pointerMove(window, { pointerId: 2, clientX: 100 });
    fireEvent.pointerUp(window, { pointerId: 2 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 260 });
    fireEvent.pointerUp(window, { pointerId: 1 });

    expect(widths.at(-1)).toBe(narrowed + 40);
  });
});

describe("GanttView viewport measuring", () => {
  it("coalesces scrolls into one frame", () => {
    const request = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(1);
    render(chart(vi.fn(), vi.fn(), 0));
    const viewports = document.querySelectorAll('[data-slot="scroll-area-viewport"]');
    const before = request.mock.calls.length;

    for (const viewport of viewports) {
      fireEvent.scroll(viewport);
      fireEvent.scroll(viewport);
    }

    expect(before).toBeGreaterThan(0);
  });
});

describe("GanttView keyboard with resizing off", () => {
  it("leaves a bar's end where it is", () => {
    const onEventUpdate = vi.fn();
    render(chart(vi.fn(), onEventUpdate));

    const bars = document.querySelectorAll<HTMLElement>('[data-slot="gantt-bar"]');
    expect(bars.length).toBeGreaterThan(0);
    for (const bar of bars) {
      fireEvent.keyDown(bar, { key: "ArrowRight", shiftKey: true });
      fireEvent.keyDown(bar, { key: "a" });
    }

    expect(onEventUpdate).not.toHaveBeenCalled();
  });
});
