import { describe, expect, it } from "vite-plus/test";

import * as kit from "../index";

describe("the package entry point", () => {
  it("exports the shared values the components import beside the component rules", () => {
    expect([kit.createFilterQuery, kit.encodeQr, kit.formatMessage, kit.isBrowserRuntime, kit.itemAt].every(Boolean)).toBe(true);
    expect(kit.MS_PER_DAY).toBe(86_400_000);
    expect([kit.parseCsv, kit.writeCsv, kit.parseTsvClipboard, kit.createCsvParser].every(Boolean)).toBe(true);
  });
});
