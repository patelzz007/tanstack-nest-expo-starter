import { describe, expect, it } from "vite-plus/test";

import { showcaseColumnHintsOf, showcaseKpisOf } from "../showcase-presentation";

describe("a showcase dataset's presentation", () => {
  it("reads the KPI tiles and column hints the API describes", () => {
    const [kpi] = showcaseKpisOf([
      {
        id: "open",
        label: "Open",
        format: { type: "number" },
        value: { current: 7, previous: null, target: null, forecast: null, history: [] },
      },
    ]);
    const [hint] = showcaseColumnHintsOf([{ id: "trend", header: "Trend", renderer: "sparkline", variant: "area" }]);

    expect(kpi).toMatchObject({ id: "open", label: "Open" });
    expect(hint).toMatchObject({ id: "trend", renderer: "sparkline", variant: "area", editable: false });
  });

  it("refuses a variant the renderer does not have", () => {
    expect(() => showcaseColumnHintsOf([{ id: "trend", header: "Trend", renderer: "sparkline", variant: "pie" }])).toThrow();
    expect(() => showcaseColumnHintsOf([{ id: "name", header: "Name", renderer: "text", variant: "bold" }])).toThrow();
    expect(showcaseColumnHintsOf([{ id: "name", header: "Name", renderer: "text" }])).toHaveLength(1);
  });
});
