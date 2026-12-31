import type { CellScalar } from "@repo/ui-kit-logic";
import { BarCell, type BarBulletCellConfig, type BulletBand } from "@repo/ui/components/data-table-cells/bar/bar-cell";
import { DATA_TABLE_CELL_DENSITIES, type DataTableCellDensity } from "@repo/ui/components/data-table-cells/shared/cell-types";
import { UiKitLabelsProvider } from "@repo/ui/components/ui-kit-labels-provider";
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels/all-language-packs";
import { cleanup, render, screen, type RenderResult } from "@testing-library/react";

import { accessibilityViolations } from "../../../../../test/axe";
import { renderOnServerThenHydrate } from "../../../../../test/server-render";

afterEach(() => {
  cleanup();
});

interface Factory {
  readonly name: string;
  readonly goal: number | null;
  readonly late: boolean;
}

const PENANG: Factory = { name: "Penang", goal: 85, late: false };

const BANDS: readonly BulletBand[] = [
  { upTo: 60, label: "Poor" },
  { upTo: 80, label: "Fair" },
  { upTo: 100, label: "Good" },
];

const OTIF: BarBulletCellConfig<Factory> = {
  variant: "bullet",
  max: 100,
  target: 80,
  bands: BANDS,
  format: { maximumFractionDigits: 0 },
};

/** Renders one bullet bar for `PENANG`. */
function renderBullet(value: CellScalar, config: BarBulletCellConfig<Factory>, density?: DataTableCellDensity): RenderResult {
  return render(<BarCell row={PENANG} value={value} config={config} density={density} className="extra" />);
}

/** The element marked with `slot` inside `container`, or `null`. */
function slot(container: HTMLElement, name: string): HTMLElement | null {
  return container.querySelector(`[data-slot="${name}"]`);
}

describe("BarCell as a bullet", () => {
  it("draws the value as a thin bar over its bands, with the target, named with both and the band", async () => {
    const { container } = renderBullet(72, OTIF);
    const root = slot(container, "cell-bar");
    expect(root?.getAttribute("data-variant")).toBe("bullet");
    expect(root?.getAttribute("data-band")).toBe("Fair");
    expect(root?.className).toContain("extra");
    expect(screen.getByRole("img", { name: "72 of target 80, Fair" })).toBeDefined();
    const bands = [...container.querySelectorAll<HTMLElement>('[data-slot="cell-bar-band"]')];
    expect(bands.map((band) => band.style.width)).toEqual(["60%", "20%", "20%"]);
    expect(bands.map((band) => band.style.insetInlineStart)).toEqual(["0%", "60%", "80%"]);
    expect(bands.at(0)?.className).toContain("bg-foreground/30");
    expect(bands.at(2)?.className).toContain("bg-foreground/12");
    const fill = slot(container, "cell-bar-fill");
    expect(fill?.style.width).toBe("72%");
    expect(fill?.className).toContain("inset-y-[30%]");
    expect(fill?.className).toContain("text-info-foreground");
    expect(slot(container, "cell-bar-target")?.style.insetInlineStart).toBe("calc(80% - 1px)");
    expect(screen.getByText("72").getAttribute("aria-hidden")).toBe("true");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("reads the target and tone per row, and falls back to the plain reading with no target or bands", () => {
    const perRow: BarBulletCellConfig<Factory> = {
      variant: "bullet",
      max: 100,
      targetFor: (factory) => factory.goal,
      toneFor: (factory) => (factory.late ? "danger" : null),
      showValue: false,
    };
    const { container, rerender } = render(<BarCell row={PENANG} value={90} config={perRow} />);
    expect(screen.getByRole("img", { name: "90 of target 85" })).toBeDefined();
    expect(slot(container, "cell-bar-band")).toBeNull();
    expect(slot(container, "cell-bar")?.getAttribute("data-band")).toBeNull();
    expect(screen.queryByText("90")).toBeNull();
    rerender(<BarCell row={{ name: "Johor", goal: null, late: true }} value={90} config={perRow} />);
    expect(screen.getByRole("img", { name: "90 of 100" })).toBeDefined();
    expect(slot(container, "cell-bar-target")).toBeNull();
    expect(slot(container, "cell-bar-fill")?.className).toContain("text-destructive-foreground");
  });

  it("puts a value past every band in the last, and clamps it for drawing", () => {
    const { container } = renderBullet(130, { ...OTIF, max: 120, maxFor: () => null });
    expect(screen.getByRole("img", { name: "130 of target 80, Good" })).toBeDefined();
    expect(slot(container, "cell-bar-fill")?.style.width).toBe("100%");
  });

  it("shows the placeholders for a missing value, text, an undrawable range or bands it cannot read", () => {
    const { unmount } = renderBullet(null, OTIF);
    expect(screen.getByText("No value")).toBeDefined();
    unmount();
    const text = renderBullet("72", OTIF);
    expect(screen.getByText("Invalid value")).toBeDefined();
    text.unmount();
    const range = renderBullet(72, { ...OTIF, min: 100 });
    expect(screen.getByText("Invalid value")).toBeDefined();
    range.unmount();
    renderBullet(72, { ...OTIF, bands: BANDS.toReversed() });
    expect(screen.getByText("Invalid value")).toBeDefined();
  });
});

describe("BarCell as a bullet: densities, direction, language and server render", () => {
  it("sizes the track to each density", () => {
    const widths: Record<DataTableCellDensity, string> = { compact: "64px", default: "80px", spacious: "96px" };
    for (const density of DATA_TABLE_CELL_DENSITIES) {
      const { unmount } = renderBullet(50, OTIF, density);
      expect(screen.getByRole("img").style.width).toBe(widths[density]);
      unmount();
    }
  });

  it("places the bands, the bar and the target with logical offsets in a right-to-left table", async () => {
    const { container } = render(
      <div dir="rtl">
        <BarCell row={PENANG} value={72} config={OTIF} />
      </div>,
    );
    expect(slot(container, "cell-bar-fill")?.className).toContain("start-0");
    expect(slot(container, "cell-bar-target")?.style.insetInlineStart).toBe("calc(80% - 1px)");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("names the bullet in the provider's language", () => {
    render(
      <UiKitLabelsProvider labels={UI_KIT_LANGUAGE_PACKS["zh-Hans"]}>
        <BarCell row={PENANG} value={72} config={OTIF} />
      </UiKitLabelsProvider>,
    );
    expect(screen.getByRole("img", { name: "72，目标 80，Fair" })).toBeDefined();
  });

  it("renders on the server and hydrates without a mismatch", () => {
    const report = renderOnServerThenHydrate(<BarCell row={PENANG} value={72} config={OTIF} />);
    expect(report.html).toContain('aria-label="72 of target 80, Fair"');
    expect(report.recoverableErrors).toBe(0);
    expect(report.consoleErrors).toBe(0);
    report.unmount();
  });
});
