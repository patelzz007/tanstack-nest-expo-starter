import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import {
  consoleGridWarnings,
  createMemoryGridUrlState,
  createFixedGridClock,
  createFixedGridTimeZoneSource,
  createMemoryGridWarnings,
  createRuntimeGridTimeZoneSource,
  type GridClock,
  gridWarning,
  type GridWarnings,
  systemGridClock,
} from "../../index";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("clocks", () => {
  it("the system clock reads the runtime's time in epoch ms", () => {
    vi.spyOn(Date, "now").mockReturnValue(1_767_225_600_000);
    const clock: GridClock = systemGridClock;
    expect(clock.now()).toBe(1_767_225_600_000);
  });

  it("a fixed clock reads the time it is set to, for tests", () => {
    const clock = createFixedGridClock(10);
    expect(clock.now()).toBe(10);
    clock.set(25);
    expect(clock.now()).toBe(25);
  });
});

describe("time-zone sources", () => {
  it("the runtime source reads the runtime's own zone, and falls back when it names none", () => {
    const runtime = createRuntimeGridTimeZoneSource("UTC");
    expect(runtime.current()).toBe(new Intl.DateTimeFormat().resolvedOptions().timeZone);
    const real = new Intl.DateTimeFormat().resolvedOptions();
    vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({ ...real, timeZone: "" });
    expect(runtime.current()).toBe("UTC");
    expect(createRuntimeGridTimeZoneSource().current()).toBe("Asia/Kuala_Lumpur");
  });

  it("the runtime source keeps one formatter across reads, and builds the next only on refresh", () => {
    const real = new Intl.DateTimeFormat().resolvedOptions();
    const options = vi
      .spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions")
      .mockReturnValue({ ...real, timeZone: "Asia/Tokyo" });
    const runtime = createRuntimeGridTimeZoneSource();
    runtime.current();
    runtime.current();
    runtime.current();
    expect(new Set(options.mock.contexts).size).toBe(1);
    runtime.refresh();
    runtime.current();
    expect(new Set(options.mock.contexts).size).toBe(2);
  });

  it("the runtime source tells its listeners when a refresh finds the zone moved, and only then", () => {
    const real = new Intl.DateTimeFormat().resolvedOptions();
    const options = vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions");
    const runtime = createRuntimeGridTimeZoneSource();
    const heard: string[] = [];
    const stop = runtime.subscribe((timeZone: string): void => void heard.push(timeZone));

    options.mockReturnValue({ ...real, timeZone: "Asia/Kuala_Lumpur" });
    expect(runtime.refresh()).toBe("Asia/Kuala_Lumpur");
    expect(runtime.refresh()).toBe("Asia/Kuala_Lumpur");
    options.mockReturnValue({ ...real, timeZone: "America/New_York" });
    expect(runtime.refresh()).toBe("America/New_York");
    stop();
    options.mockReturnValue({ ...real, timeZone: "Europe/London" });
    runtime.refresh();

    expect(heard).toEqual(["America/New_York"]);
  });

  it("a fixed source answers its zone and never calls a listener back", () => {
    const listener = vi.fn();
    const fixed = createFixedGridTimeZoneSource("America/New_York");
    expect(fixed.current()).toBe("America/New_York");
    fixed.subscribe(listener)();
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("warnings", () => {
  it("the console adapter writes one line with the code", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation((): void => undefined);
    const warnings: GridWarnings = consoleGridWarnings;
    warnings.warn(gridWarning("feature-repeated", "sorting", "sorting is listed twice"));
    expect(warn).toHaveBeenCalledWith("[data-grid] feature-repeated: sorting is listed twice");
  });

  it("the memory adapter keeps every warning in order, and can be cleared", () => {
    const warnings = createMemoryGridWarnings();
    warnings.warn(gridWarning("feature-repeated", "a", "first"));
    warnings.warn(gridWarning("invalid-option", "b", "second"));
    expect(warnings.list().map((warning) => warning.message)).toEqual(["first", "second"]);
    warnings.clear();
    expect(warnings.list()).toEqual([]);
  });
});

describe("createMemoryGridUrlState", () => {
  it("keeps only the grid's own parameters, and reads the latest write", () => {
    const url = createMemoryGridUrlState(
      ["q", "page"],
      new Map([
        ["q", "milk"],
        ["other", "x"],
      ]),
    );
    expect(url.read()).toEqual(new Map([["q", "milk"]]));
    url.write(
      new Map([
        ["page", "2"],
        ["tab", "y"],
      ]),
      { replace: false },
    );
    expect(url.read()).toEqual(new Map([["page", "2"]]));
  });

  it("adds a history entry for each write unless it replaces, steps back, and tells its listeners", () => {
    const url = createMemoryGridUrlState(["q"]);
    const heard: string[] = [];
    const stop = url.subscribe((params) => heard.push(params.get("q") ?? ""));
    url.write(new Map([["q", "m"]]), { replace: false });
    url.write(new Map([["q", "mi"]]), { replace: true });
    expect(url.history()).toEqual([new Map(), new Map([["q", "mi"]])]);
    url.back();
    expect(url.read()).toEqual(new Map());
    url.back();
    expect(url.history()).toHaveLength(1);
    stop();
    url.write(new Map([["q", "x"]]), { replace: false });
    expect(heard).toEqual(["m", "mi", ""]);
  });
});
