import { Gantt, type GanttApi } from "@repo/ui/components/gantt/gantt";
import type { GanttSlotDraft } from "@repo/ui/components/gantt/gantt-types";
// @vitest-environment jsdom
// The Gantt overview example (c-gantt-1) lets an unscheduled row take ONE schedule: a slot on a named row with no bar
// becomes a bar titled after the row, and a slot with no row, or on a row that already has a bar, is refused.
import { act, cleanup, render } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { canScheduleRow, scheduleRow } from "@/features/showcase/examples/gantt/gantt-1";

import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

const START = new Date("2026-06-15T00:00:00.000Z");
const END = new Date("2026-06-19T00:00:00.000Z");

afterEach((): void => {
  cleanup();
});

/** An all-day slot over the sample week, on `resourceId`'s row, or on no row. */
function slot(resourceId?: string): GanttSlotDraft {
  return resourceId === undefined
    ? { start: START, end: END, allDay: true }
    : { start: START, end: END, allDay: true, resourceId };
}

/** A real, empty gantt's api, so the rules run against the store they drive in the example. */
function emptyGanttApi(): GanttApi {
  const apiRef: React.RefObject<GanttApi | null> = React.createRef();
  render(<Gantt defaultEvents={[]} resources={[]} apiRef={apiRef} />, { wrapper: UiKitTestProviders });
  const api = apiRef.current;
  if (api === null) {
    throw new Error("the gantt did not hand over its api");
  }
  return api;
}

describe("scheduling an unscheduled gantt row", () => {
  installJsdomUiShims();

  it("refuses a slot with no row, and does nothing before the gantt is mounted", () => {
    expect(canScheduleRow(null, slot())).toBe(false);
    expect(canScheduleRow(null, slot(""))).toBe(false);
    expect(canScheduleRow(null, slot("marketing-site"))).toBe(true);

    expect((): void => {
      scheduleRow(null, slot("marketing-site"));
    }).not.toThrow();
  });

  it("schedules a named row once, titled after the row, and a row it does not know as a new schedule", () => {
    const api = emptyGanttApi();
    expect(canScheduleRow(api, slot("marketing-site"))).toBe(true);

    act((): void => {
      scheduleRow(api, slot("marketing-site"));
      scheduleRow(api, slot("unknown-row"));
      scheduleRow(api, slot(""));
      scheduleRow(api, slot());
    });

    expect(api.getEvents().map((event) => [event.id, event.title])).toEqual([
      ["scheduled-marketing-site", "Marketing site"],
      ["scheduled-unknown-row", "New schedule"],
    ]);
    expect(canScheduleRow(api, slot("marketing-site"))).toBe(false);
  });
});
