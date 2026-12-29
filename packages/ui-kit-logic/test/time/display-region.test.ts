import { describe, expect, it } from "vite-plus/test";

import { PLATFORM_DISPLAY_REGION } from "../../src/time/display-region";

describe("PLATFORM_DISPLAY_REGION", () => {
  it("names a locale and a time zone the runtime understands", () => {
    const format = new Intl.DateTimeFormat(PLATFORM_DISPLAY_REGION.locale, { timeZone: PLATFORM_DISPLAY_REGION.timeZone });
    expect(format.resolvedOptions().timeZone).toBe("Asia/Kuala_Lumpur");
  });
});
