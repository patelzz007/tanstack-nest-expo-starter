import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vite-plus/test";

describe.each(["mobile", "admin"])("the %s showcase", (app) => {
  it("commits the modules the generator writes today", () => {
    const script = fileURLToPath(new URL(`../../../../apps/${app}/scripts/showcase.ts`, import.meta.url));

    const output = execFileSync(process.execPath, ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", script, "--check"], {
      encoding: "utf8",
    });

    expect(output).toContain("current");
  }, 120_000);
});
