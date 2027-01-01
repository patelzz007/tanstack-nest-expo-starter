import { describe, expect, it } from "vite-plus/test";

import { instantText } from "../instant-text.js";

// 1:00 on 1 January 2027 in Kuala Lumpur, which is 13:00 on 31 December 2026 in New York (the owner's example).
const NEW_YEAR_IN_KL = Date.UTC(2026, 11, 31, 17, 0, 0, 0);

describe("instantText", () => {
  it("writes the viewer's own wall-clock time with the zone's offset", () => {
    expect(instantText(NEW_YEAR_IN_KL, "Asia/Kuala_Lumpur")).toBe("2027-01-01T01:00:00.000+08:00");
    expect(instantText(NEW_YEAR_IN_KL, "America/New_York")).toBe("2026-12-31T12:00:00.000-05:00");
    expect(instantText(NEW_YEAR_IN_KL + 7, "UTC")).toBe("2026-12-31T17:00:00.007+00:00");
  });

  it("uses the offset in force at that instant, and zones whose offset is not whole hours", () => {
    expect(instantText(Date.UTC(2026, 6, 1, 12), "America/New_York")).toBe("2026-07-01T08:00:00.000-04:00");
    expect(instantText(Date.UTC(2026, 0, 1), "Asia/Kolkata")).toBe("2026-01-01T05:30:00.000+05:30");
    expect(instantText(0, "UTC")).toBe("1970-01-01T00:00:00.000+00:00");
  });
});
