import { createGridIntrospection, resolveGridFeatures } from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import {
  clipboard,
  editing,
  fillHandle,
  formatting,
  formulas,
  history,
  rangeSelection,
  sheets,
  spreadsheetCapabilities,
  spreadsheetPreset,
  validation,
  type SpreadsheetFeature,
} from "../spreadsheet-features";

/** The capabilities of a feature list, as the engine resolves it. */
function capabilitiesOf(features: readonly SpreadsheetFeature[]): ReturnType<typeof spreadsheetCapabilities> {
  return spreadsheetCapabilities(features, createGridIntrospection(resolveGridFeatures(features)));
}

describe("the Spreadsheet's features", () => {
  it("turns everything but validation on in the preset", () => {
    expect(capabilitiesOf(spreadsheetPreset())).toEqual({
      ranges: true,
      clipboard: {},
      editing: true,
      history: {},
      fill: true,
      formatting: {},
      formulas: {},
      validation: null,
      sheets: true,
    });
  });

  it("reads each feature's options, the first of a repeated one", () => {
    const capabilities = capabilitiesOf([
      rangeSelection(),
      editing(),
      clipboard({ pastePolicy: "all-or-nothing" }),
      clipboard({ pastePolicy: "valid-cells" }),
      history({ limit: 5 }),
      formulas({ names: [] }),
      formatting({ currency: "MYR" }),
      validation({ validator: { validate: () => ({ ok: true }) } }),
      fillHandle(),
      sheets(),
    ]);
    expect(capabilities.clipboard).toEqual({ pastePolicy: "all-or-nothing" });
    expect(capabilities.history).toEqual({ limit: 5 });
    expect(capabilities.formatting).toEqual({ currency: "MYR" });
    expect(capabilities.validation?.validator.validate).toBeDefined();
  });

  it("leaves out a feature whose dependency is missing", () => {
    const capabilities = capabilitiesOf([clipboard(), editing(), fillHandle()]);
    expect(capabilities).toMatchObject({ ranges: false, clipboard: null, editing: false, fill: false });
  });
});
