// @vitest-environment jsdom
// The date and time examples print what they hold as JSON, so a reader sees the value a picker hands back.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { Calendar30Example } from "@/features/showcase/examples/calendar/calendar-30";
import { Input11Example } from "@/features/showcase/examples/input/input-11";
import { Input14Example } from "@/features/showcase/examples/input/input-14";
import { Input33Example } from "@/features/showcase/examples/input/input-33";

import { installJsdomUiShims } from "../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../test/showcase/providers";

beforeEach((): void => {
  installJsdomUiShims();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 5, 15, 12));
});

afterEach((): void => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const json = (): string => screen.getByRole("status").textContent;

function typeInto(name: string, text: string): void {
  const field = screen.getByRole("textbox", { name });
  fireEvent.change(field, { target: { value: text } });
  fireEvent.blur(field);
}

describe("date and time examples", (): void => {
  it("shows the picked day", (): void => {
    render(<Input11Example />, { wrapper: UiKitTestProviders });
    expect(JSON.parse(json())).toEqual({ date: null });

    fireEvent.click(screen.getByRole("button", { name: "Date" }));
    fireEvent.click(screen.getByRole("button", { name: /June 20th, 2026/ }));

    expect(JSON.parse(json())).toEqual({ date: "2026-06-20" });
  });

  it("shows the typed time, with seconds only where the field takes them", (): void => {
    render(<Input14Example />, { wrapper: UiKitTestProviders });
    typeInto("Time", "930");
    expect(JSON.parse(json())).toEqual({ time: "09:30" });
    cleanup();

    render(<Input33Example />, { wrapper: UiKitTestProviders });
    typeInto("Time with seconds", "214530");
    expect(JSON.parse(json())).toEqual({ time: "21:45:30" });
  });

  it("shows the range's day and times", (): void => {
    render(<Calendar30Example />, { wrapper: UiKitTestProviders });

    expect(JSON.parse(json())).toEqual({ date: "2026-06-12", startTime: "10:30", endTime: "12:30" });
  });
});
