import {
  GRID_AUTO_SIZE_SLACK_PX,
  measureGridColumnWidths,
} from "@repo/ui/internal/data-grid/features/column-sizing/column-auto-size";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

/** A table whose cells carry `data-column-id`, in `document`. */
function tableOf(owner: Document, html: string): HTMLElement {
  const table = owner.createElement("table");
  table.innerHTML = html;
  owner.body.append(table);
  return table;
}

/** Makes every measuring box as wide as 8 pixels per character of its text. */
function measureByText(): void {
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function scrollWidth(this: HTMLElement): number {
    return this.dataset.slot === "data-table-measure" ? (this.textContent?.length ?? 0) * 8 : 0;
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("measureGridColumnWidths", () => {
  it("takes the widest rendered cell of each column, with its padding, and removes its boxes", () => {
    measureByText();
    const table = tableOf(
      document,
      `<thead><tr><th data-column-id="name" style="padding: 0 30px">Name</th>
        <th data-column-id="age" style="padding: 0">Age</th></tr></thead>
       <tbody><tr><td data-column-id="name">Christopher</td><td data-column-id="age" style="padding: 0">7</td></tr>
        <tr><td data-column-id="name">Al</td><td data-column-id="other">x</td></tr></tbody>`,
    );
    const widths = measureGridColumnWidths(table, ["name", "age", "missing"]);
    expect(widths).toEqual(
      new Map([
        ["name", 4 * 8 + 60 + GRID_AUTO_SIZE_SLACK_PX],
        ["age", 3 * 8 + GRID_AUTO_SIZE_SLACK_PX],
      ]),
    );
    expect(table.querySelector('[data-slot="data-table-measure"]')).toBeNull();
  });

  it("uses the box's layout width when it is wider than its scroll width", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(DOMRect.fromRect({ width: 40.2 }));
    const table = tableOf(document, `<tbody><tr><td data-column-id="a" style="padding: 0">x</td></tr></tbody>`);
    expect(measureGridColumnWidths(table, ["a"]).get("a")).toBe(41 + GRID_AUTO_SIZE_SLACK_PX);
  });

  it("measures a table in a document with no window, without padding", () => {
    const owner = document.implementation.createHTMLDocument("detached");
    const table = tableOf(owner, `<tbody><tr><td data-column-id="a" style="padding: 9px">x</td></tr></tbody>`);
    expect(measureGridColumnWidths(table, ["a"]).get("a")).toBe(GRID_AUTO_SIZE_SLACK_PX);
  });
});
