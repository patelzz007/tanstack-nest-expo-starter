import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

describe("the mobile showcase", () => {
  it("commits the modules the generator writes today", () => {
    const script = fileURLToPath(new URL("../../../apps/mobile/scripts/showcase.ts", import.meta.url));

    const output = execFileSync(process.execPath, ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", script, "--check"], {
      encoding: "utf8",
    });

    expect(output).toContain("current");
  }, 120_000);
});
