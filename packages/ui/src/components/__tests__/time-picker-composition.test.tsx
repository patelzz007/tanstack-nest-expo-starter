import {
  TimePicker,
  TimePickerClear,
  TimePickerColumn,
  TimePickerColumns,
  TimePickerConfirm,
  TimePickerContent,
  TimePickerFooter,
  TimePickerNow,
  TimePickerPanel,
  TimePickerTrigger,
} from "@repo/ui/components/time-picker";
// The time picker composed by hand. An inline panel named by a visible label takes the consumer's own columns and
// footer; footer actions carry their own text, and a consumer's handler that prevents the default stops Now, Clear and
// Confirm. An hour-only, 12-hour picker with the period first draws the period column before the hours and no minutes.
// A popup named by a visible label takes the consumer's own children.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";

import { stubResizeObserverForCalendarDropdowns } from "./calendar-dropdowns";

const TWELVE_HOUR = 12;

beforeEach((): void => {
  stubResizeObserverForCalendarDropdowns();
});

afterEach((): void => {
  cleanup();
  vi.unstubAllGlobals();
});

function preventDefault(event: React.SyntheticEvent): void {
  event.preventDefault();
}

describe("TimePicker composed by hand", () => {
  it("takes its own columns and footer inline, and a prevented action does nothing", () => {
    const onValueChange = vi.fn<(value: string | null) => void>();
    render(
      <>
        <span id="start-label">Start</span>
        <TimePicker aria-labelledby="start-label" defaultValue="09:30" onValueChange={onValueChange} requireConfirm>
          <TimePickerPanel>
            <TimePickerColumns>
              <TimePickerColumn type="hour" />
            </TimePickerColumns>
            <TimePickerFooter>
              <TimePickerNow onClick={preventDefault}>Right now</TimePickerNow>
              <TimePickerClear onClick={preventDefault}>Wipe</TimePickerClear>
              <TimePickerConfirm onClick={preventDefault}>Done</TimePickerConfirm>
            </TimePickerFooter>
          </TimePickerPanel>
        </TimePicker>
      </>,
      {},
    );

    expect(screen.getByRole("group", { name: "Start" })).not.toBeNull();
    expect(screen.getAllByRole("listbox")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Right now" }));
    fireEvent.click(screen.getByRole("button", { name: "Wipe" }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("draws the period first and no minutes for an hour-only 12-hour picker", () => {
    render(
      <TimePicker aria-label="Start" granularity="hour" hourCycle={TWELVE_HOUR} periodPosition="start">
        <TimePickerPanel />
      </TimePicker>,
      {},
    );
    const columns = screen.getAllByRole("listbox");
    expect(columns).toHaveLength(2);
    expect(columns.at(0)?.querySelector('[role="option"]')?.textContent).toMatch(/AM|PM/u);
  });

  it("takes its own children in a popup named by a visible label", () => {
    render(
      <>
        <span id="end-label">End</span>
        <TimePicker aria-labelledby="end-label" defaultOpen>
          <TimePickerTrigger />
          <TimePickerContent>
            <TimePickerColumns />
          </TimePickerContent>
        </TimePicker>
      </>,
      {},
    );
    expect(screen.getByRole("dialog", { name: "End" })).not.toBeNull();
    expect(document.querySelector("[data-slot=time-picker-footer]")).toBeNull();
  });
});
