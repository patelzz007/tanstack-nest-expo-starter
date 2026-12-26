import { healthResponseSchema } from "@repo/contracts";

import { HealthController } from "./health.controller.js";

describe("HealthController", () => {
  it("returns a payload matching the shared contract", () => {
    const result = new HealthController().check();

    expect(healthResponseSchema.safeParse(result).success).toBe(true);
  });
});
