import { createFixedGridTimeZoneSource, type RuntimeGridTimeZoneSource } from "@repo/ui-kit-logic";
import { act, renderHook } from "@testing-library/react-native";
import { AppState, type AppStateStatus } from "react-native";

import { createNativeGridTimeZoneSource, nativeGridTimeZoneSource, useGridTimeZone } from "../grid-time-zone";

/** A runtime zone that a test moves, as a phone's does when its owner lands in another zone. */
function movableZone(initial: string): RuntimeGridTimeZoneSource & { move(timeZone: string): void } {
  let zone = initial;
  return {
    ...createFixedGridTimeZoneSource(initial),
    current: (): string => zone,
    refresh: (): string => zone,
    move: (next: string): void => void (zone = next),
  };
}

/** Captures the AppState listener the source registers, and counts its removals. */
function captureAppState(): { change(status: AppStateStatus): void; readonly remove: jest.Mock<void, []> } {
  let listener: (status: AppStateStatus) => void = (): void => undefined;
  const remove = jest.fn<void, []>();
  jest.spyOn(AppState, "addEventListener").mockImplementation((_type, next) => {
    listener = next;
    return { remove };
  });
  return { change: (status): void => listener(status), remove };
}

describe("the phone's time zone source", () => {
  it("reads the runtime's zone", () => {
    expect(nativeGridTimeZoneSource.current()).toBe(new Intl.DateTimeFormat().resolvedOptions().timeZone);
  });

  it("reads the zone again when the app comes back, and says so only when it moved", () => {
    const appState = captureAppState();
    const runtime = movableZone("Asia/Kuala_Lumpur");
    const source = createNativeGridTimeZoneSource(runtime);
    const seen: string[] = [];

    const stop = source.subscribe((timeZone): void => void seen.push(timeZone));
    appState.change("active");
    runtime.move("America/New_York");
    appState.change("background");
    appState.change("active");
    appState.change("active");
    stop();

    expect(seen).toEqual(["America/New_York"]);
    expect(source.current()).toBe("America/New_York");
    expect(appState.remove).toHaveBeenCalledTimes(1);
  });
});

describe("useGridTimeZone", () => {
  it("reads the phone's own zone by default", async () => {
    captureAppState();
    const { result } = await renderHook(() => useGridTimeZone());

    expect(result.current).toBe(nativeGridTimeZoneSource.current());
  });

  it("renders the viewer's zone, and again once it moves", async () => {
    const appState = captureAppState();
    const runtime = movableZone("Asia/Kuala_Lumpur");
    const source = createNativeGridTimeZoneSource(runtime);
    const { result } = await renderHook(() => useGridTimeZone(source));

    expect(result.current).toBe("Asia/Kuala_Lumpur");
    runtime.move("Europe/London");
    await act((): void => appState.change("active"));

    expect(result.current).toBe("Europe/London");
  });
});
