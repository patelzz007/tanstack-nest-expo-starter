import { describe, expect, it } from "vite-plus/test";

import { PLATFORM_DISPLAY_REGION } from "../../../time/display-region";
import { resolveDisplayRegion } from "../time-zone";

describe("resolveDisplayRegion", () => {
  it("uses the consumer's zone first", () => {
    expect(resolveDisplayRegion({ locale: "en-MY", timeZone: "Europe/London", viewerTimeZone: "America/New_York" })).toEqual({
      locale: "en-MY",
      timeZone: "Europe/London",
      source: "consumer",
    });
  });

  it("then the viewer's zone", () => {
    expect(resolveDisplayRegion({ locale: "en-US", viewerTimeZone: "America/New_York" })).toEqual({
      locale: "en-US",
      timeZone: "America/New_York",
      source: "viewer",
    });
    expect(resolveDisplayRegion({ locale: "en-US", timeZone: "Not/AZone", viewerTimeZone: "America/New_York" })).toMatchObject({
      timeZone: "America/New_York",
      source: "viewer",
    });
  });

  it("then the platform's zone, which a server render and the hydrating client share", () => {
    expect(resolveDisplayRegion({ locale: "en-MY", viewerTimeZone: null })).toEqual({
      locale: "en-MY",
      timeZone: PLATFORM_DISPLAY_REGION.timeZone,
      source: "platform",
    });
    expect(resolveDisplayRegion({ locale: "en-MY", viewerTimeZone: "Bad/Zone" })).toMatchObject({ source: "platform" });
    expect(resolveDisplayRegion({ locale: "en-MY", viewerTimeZone: null, fallbackTimeZone: "UTC" })).toMatchObject({
      timeZone: "UTC",
      source: "platform",
    });
  });
});
