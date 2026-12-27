import { createGantt, type TypedGanttProps } from "@repo/ui/components/gantt/create-gantt";
import { Gantt } from "@repo/ui/components/gantt/gantt";
import { GanttBar } from "@repo/ui/components/gantt/gantt-bar";
import type { GanttEvent, GanttOccurrence } from "@repo/ui/components/gantt/gantt-types";
import { GanttView } from "@repo/ui/components/gantt/gantt-view";
import { act, render, renderHook, screen } from "@testing-library/react";
import type * as React from "react";

import { stubGanttBrowserApis } from "./gantt-testing";

// Views read the clock (today, the now line, past bars), so what these tests reach would
// otherwise depend on the day they run. A Wednesday inside the fixtures' month.
beforeEach(() => {
  stubGanttBrowserApis();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-03-18T12:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

interface Task {
  readonly owner: string;
}

const day = (iso: string): Date => new Date(`${iso}T00:00:00Z`);

const task = (id: string, from: string, to: string): GanttEvent<Task> => ({
  id,
  title: id,
  start: day(from),
  end: day(to),
  resourceId: "r",
  data: { owner: `owner of ${id}` },
});

const events = [task("a", "2026-03-09", "2026-03-12"), task("b", "2026-03-10", "2026-03-13")];

const base: TypedGanttProps<Task> = {
  timeZone: "UTC",
  defaultDate: day("2026-03-10"),
  defaultScale: "month",
  defaultEvents: events,
  resources: [{ id: "r", title: "Row" }],
};

const kit = createGantt<Task>();

const inKit = <TResult,>(use: () => TResult, props: TypedGanttProps<Task> = base) =>
  renderHook(use, {
    wrapper: ({ children }: { children: React.ReactNode }) => <kit.Gantt {...props}>{children}</kit.Gantt>,
  });

const owner = (occurrence: GanttOccurrence<Task>): string | undefined => occurrence.event.data?.owner;

describe("createGantt", () => {
  it("hands every hook the consumer’s own event data", () => {
    const { result } = inKit(() => ({
      gantt: kit.useGantt(),
      settings: kit.useGanttSettings(),
      config: kit.useGanttViewConfig(),
      owners: kit.useGanttSelector((state) => state.events.map((event) => event.data?.owner).join(", ")),
      occurrences: kit.useGanttOccurrences(),
      node: kit.useGanttNodeSchedules("r"),
    }));

    expect(result.current.owners).toBe("owner of a, owner of b");
    expect(result.current.occurrences.map(owner)).toEqual(["owner of a", "owner of b"]);
    expect(result.current.node.schedules.map(owner)).toEqual(["owner of a", "owner of b"]);
    expect(result.current.node.conflicts.map((pair) => pair.map(owner))).toEqual([["owner of a", "owner of b"]]);
    expect(result.current.settings.timeZone).toBe("UTC");
    expect(result.current.config.scrollbars).toBe("custom");

    act(() => result.current.gantt.api.addEvent(task("c", "2026-03-20", "2026-03-21")));
    expect(result.current.owners).toBe("owner of a, owner of b, owner of c");
  });

  it("adopts an instance from its own state hook, with a selector equality check", () => {
    const { result } = renderHook(() => kit.useGanttState(base));
    const { result: inside } = inKit(
      () => ({
        scales: kit.useGanttSelector((state) => [state.scale], { isEqual: (a, b) => a.at(0) === b.at(0) }),
        gantt: kit.useGantt(),
      }),
      { calendar: result.current },
    );

    expect(inside.current.scales).toEqual(["month"]);
    expect(inside.current.gantt).toBe(result.current);
  });

  it("refuses to be read outside its own Gantt", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => renderHook(() => kit.useGantt())).toThrow("this createGantt's <Gantt>");
    expect(() =>
      renderHook(() => kit.useGantt(), {
        wrapper: ({ children }: { children: React.ReactNode }) => <Gantt timeZone="UTC">{children}</Gantt>,
      }),
    ).toThrow("this createGantt's <Gantt>");
    vi.restoreAllMocks();
  });

  it("renders the shared view and types the bar context from the store", () => {
    const Owner = (): React.JSX.Element => (
      <span>{`bar of ${kit.useGanttBarContext().segment.occurrence.event.data?.owner}`}</span>
    );

    render(
      <kit.Gantt {...base} renderEvent={() => <Owner />}>
        <GanttView />
      </kit.Gantt>,
    );

    expect(screen.getByText("bar of owner of a")).toBeInTheDocument();
    expect(screen.getByText("bar of owner of b")).toBeInTheDocument();
  });

  it("rejects a bar the store does not know", () => {
    const Owner = (): React.JSX.Element => <span>{kit.useGanttBarContext().occurrence.event.data?.owner}</span>;
    const occurrence: GanttOccurrence<Task> = {
      key: "gone::x",
      eventId: "gone",
      event: task("gone", "2026-03-09", "2026-03-12"),
      start: day("2026-03-09"),
      end: day("2026-03-12"),
      allDay: false,
      isRecurring: false,
    };

    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() =>
      render(
        <kit.Gantt {...base}>
          <GanttBar
            segment={{
              occurrence,
              day: occurrence.start,
              isStart: true,
              isEnd: true,
              continuesBefore: false,
              continuesAfter: false,
            }}
          >
            <Owner />
          </GanttBar>
        </kit.Gantt>,
      ),
    ).toThrow('Gantt has no event "gone"');
    vi.restoreAllMocks();
  });
});
