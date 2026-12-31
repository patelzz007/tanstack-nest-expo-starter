import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { PLATFORM_DISPLAY_REGION } from "../../../time/display-region";
import { fixedTimeZonePort, resolveDisplayRegion, RUNTIME_TIME_ZONE, UNKNOWN_VIEWER_TIME_ZONE } from "../time-zone";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("resolveDisplayRegion", () => {
  it("uses the consumer's zone first", () => {
    expect(
      resolveDisplayRegion({ locale: "en-MY", timeZone: "Europe/London", port: fixedTimeZonePort("America/New_York") }),
    ).toEqual({ locale: "en-MY", timeZone: "Europe/London", source: "consumer" });
  });

  it("then the viewer's zone", () => {
    expect(resolveDisplayRegion({ locale: "en-US", port: fixedTimeZonePort("America/New_York") })).toEqual({
      locale: "en-US",
      timeZone: "America/New_York",
      source: "viewer",
    });
    expect(
      resolveDisplayRegion({ locale: "en-US", timeZone: "Not/AZone", port: fixedTimeZonePort("America/New_York") }),
    ).toMatchObject({ timeZone: "America/New_York", source: "viewer" });
  });

  it("then the platform's zone, which a server render and the hydrating client share", () => {
    expect(resolveDisplayRegion({ locale: "en-MY", port: UNKNOWN_VIEWER_TIME_ZONE })).toEqual({
      locale: "en-MY",
      timeZone: PLATFORM_DISPLAY_REGION.timeZone,
      source: "platform",
    });
    expect(resolveDisplayRegion({ locale: "en-MY", port: fixedTimeZonePort("Bad/Zone") })).toMatchObject({
      source: "platform",
    });
    expect(resolveDisplayRegion({ locale: "en-MY", port: UNKNOWN_VIEWER_TIME_ZONE, fallbackTimeZone: "UTC" })).toMatchObject({
      timeZone: "UTC",
      source: "platform",
    });
  });
});

describe("RUNTIME_TIME_ZONE", () => {
  it("reports the runtime's own zone", () => {
    expect(RUNTIME_TIME_ZONE.viewerTimeZone()).toBe(new Intl.DateTimeFormat().resolvedOptions().timeZone);
  });

  it("reports no zone when the runtime names none", () => {
    const real = new Intl.DateTimeFormat().resolvedOptions();
    vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({ ...real, timeZone: "" });
    expect(RUNTIME_TIME_ZONE.viewerTimeZone()).toBeNull();
  });
});
