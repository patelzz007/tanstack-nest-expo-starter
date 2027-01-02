import type { CellScalar } from "@repo/ui-kit-logic";
import { CheckCell, type CheckCellConfig } from "@repo/ui/components/data-table-cells/check/check-cell";
import { DataTableCellFormatProvider } from "@repo/ui/components/data-table-cells/shared/cell-format-context";
import { DATA_TABLE_CELL_DENSITIES, type DataTableCellDensity } from "@repo/ui/components/data-table-cells/shared/cell-types";
import { UiKitLabelsProvider } from "@repo/ui/components/ui-kit-labels-provider";
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels/all-language-packs";
import { cleanup, render, screen, type RenderResult } from "@testing-library/react";

import { accessibilityViolations } from "../../../../../test/axe";
import { renderOnServerThenHydrate } from "../../../../../test/server-render";

afterEach(() => {
  cleanup();
});

interface Control {
  readonly id: string;
}

const CONTROL: Control = { id: "C-1" };

/** Renders one check cell for `CONTROL`. */
function renderCheck(value: CellScalar, config: CheckCellConfig = {}, density?: DataTableCellDensity): RenderResult {
  return render(<CheckCell row={CONTROL} value={value} config={config} density={density} className="extra" />);
}

/** The cell's root. */
function root(container: HTMLElement): HTMLElement | null {
  return container.querySelector('[data-slot="cell-check"]');
}

describe("CheckCell's answers", () => {
  it("shows a yes as a check, a no as a cross and N/A as a dash, each named", async () => {
    const { container } = render(
      <div>
        <CheckCell row={CONTROL} value config={{}} />
        <CheckCell row={CONTROL} value={false} config={{}} />
        <CheckCell row={CONTROL} value="yes" config={{}} />
        <CheckCell row={CONTROL} value="no" config={{}} />
        <CheckCell row={CONTROL} value="na" config={{}} />
      </div>,
    );
    const cells = [...container.querySelectorAll('[data-slot="cell-check"]')];
    expect(cells.map((cell) => cell.getAttribute("data-answer"))).toEqual(["yes", "no", "yes", "no", "notApplicable"]);
    expect(cells.map((cell) => cell.textContent)).toEqual(["Yes", "No", "Yes", "No", "Not applicable"]);
    expect(cells.map((cell) => cell.querySelector("svg")?.getAttribute("class") ?? "")).toEqual([
      expect.stringContaining("lucide-check"),
      expect.stringContaining("lucide-x"),
      expect.stringContaining("lucide-check"),
      expect.stringContaining("lucide-x"),
      expect.stringContaining("lucide-minus"),
    ]);
    for (const cell of cells) {
      expect(cell.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    }
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("tones a yes as good news by default, and a no as bad news", () => {
    const { container, unmount } = renderCheck(true);
    expect(root(container)?.className).toContain("text-success-foreground");
    expect(root(container)?.className).toContain("extra");
    unmount();
    const no = renderCheck(false);
    expect(root(no.container)?.className).toContain("text-destructive-foreground");
    no.unmount();
    const na = renderCheck("na");
    expect(root(na.container)?.className).toContain("text-muted-foreground");
  });

  it("turns the tones round when a no is the good answer, and drops them when neither is", () => {
    const { container, unmount } = renderCheck(true, { goodAnswer: "no" });
    expect(root(container)?.className).toContain("text-destructive-foreground");
    unmount();
    const no = renderCheck(false, { goodAnswer: "no" });
    expect(root(no.container)?.className).toContain("text-success-foreground");
    no.unmount();
    const neutral = renderCheck(true, { goodAnswer: "neutral" });
    expect(root(neutral.container)?.className).toContain("text-foreground");
  });

  it("uses the column's own words, shown beside the icon when asked", () => {
    const { container } = render(
      <div>
        <CheckCell row={CONTROL} value config={{ labels: { yes: "Overdue" }, showLabel: true }} />
        <CheckCell row={CONTROL} value={false} config={{ labels: { no: "On time" } }} />
        <CheckCell row={CONTROL} value="na" config={{ labels: { notApplicable: "Exempt" }, showLabel: true }} />
      </div>,
    );
    expect(screen.getByText("Overdue").className).not.toContain("sr-only");
    expect(screen.getByText("On time").className).toContain("sr-only");
    expect(screen.getByText("Exempt").className).not.toContain("sr-only");
    expect(container.querySelectorAll('[data-slot="cell-check"]')).toHaveLength(3);
  });
});

describe("CheckCell's placeholders", () => {
  it("shows the empty placeholder for a missing value", () => {
    renderCheck(null);
    expect(screen.getByText("No value")).toBeDefined();
  });

  it("shows the invalid placeholder for anything that is not an answer", () => {
    const { unmount } = renderCheck("maybe");
    expect(screen.getByText("Invalid value")).toBeDefined();
    unmount();
    renderCheck(1);
    expect(screen.getByText("Invalid value")).toBeDefined();
  });
});

describe("CheckCell's densities, direction, language and server render", () => {
  it("sizes the icon and text to each density", () => {
    const icons: Record<DataTableCellDensity, string> = { compact: "size-3", default: "size-3.5", spacious: "size-4" };
    for (const density of DATA_TABLE_CELL_DENSITIES) {
      const { container, unmount } = renderCheck(true, {}, density);
      expect(container.querySelector("svg")?.getAttribute("class")).toContain(icons[density]);
      expect(root(container)?.className).toContain(density === "compact" ? "text-xs" : "text-sm");
      unmount();
    }
  });

  it("takes the density from the provider", () => {
    const { container } = render(
      <DataTableCellFormatProvider locale="en-MY" density="spacious">
        <CheckCell row={CONTROL} value config={{}} />
      </DataTableCellFormatProvider>,
    );
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("size-4");
  });

  it("reads the same in a right-to-left table", async () => {
    const { container } = render(
      <div dir="rtl">
        <CheckCell row={CONTROL} value config={{ showLabel: true }} />
      </div>,
    );
    expect(root(container)?.className).toContain("inline-flex");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("names the answer in the provider's language", () => {
    render(
      <UiKitLabelsProvider labels={UI_KIT_LANGUAGE_PACKS.ms}>
        <CheckCell row={CONTROL} value="na" config={{}} />
      </UiKitLabelsProvider>,
    );
    expect(screen.getByText("Tidak berkenaan")).toBeDefined();
  });

  it("renders on the server and hydrates without a mismatch", () => {
    const report = renderOnServerThenHydrate(<CheckCell row={CONTROL} value="yes" config={{}} />);
    expect(report.html).toContain("Yes");
    expect(report.recoverableErrors).toBe(0);
    expect(report.consoleErrors).toBe(0);
    report.unmount();
  });
});
