import { BarCell, type BarSegment, type BarStackedCellConfig } from "@repo/ui/components/data-table-cells/bar/bar-cell";
import { DATA_TABLE_CELL_DENSITIES, type DataTableCellDensity } from "@repo/ui/components/data-table-cells/shared/cell-types";
import { UiKitLabelsProvider } from "@repo/ui/components/ui-kit-labels-provider";
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels/all-language-packs";
import { cleanup, render, screen, type RenderResult } from "@testing-library/react";

import { accessibilityViolations } from "../../../../../test/axe";
import { renderOnServerThenHydrate } from "../../../../../test/server-render";

afterEach(() => {
  cleanup();
});

interface Team {
  readonly name: string;
  readonly channels: readonly BarSegment[];
  readonly capacity: number | null;
}

const SUPPORT: Team = {
  name: "Support",
  channels: [
    { label: "Email", value: 40 },
    { label: "Chat", value: 35 },
    { label: "Phone", value: 25 },
  ],
  capacity: 200,
};

const BY_CHANNEL: BarStackedCellConfig<Team> = { variant: "stacked", segments: (team) => team.channels };

/** Renders one stacked bar. */
function renderStacked(
  config: BarStackedCellConfig<Team> = BY_CHANNEL,
  row: Team = SUPPORT,
  density?: DataTableCellDensity,
): RenderResult {
  return render(<BarCell row={row} value={null} config={config} density={density} className="extra" />);
}

/** Every segment inside `container`. */
function segments(container: HTMLElement): readonly HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>('[data-slot="cell-bar-segment"]')];
}

describe("BarCell as a stacked bar", () => {
  it("lays the parts end to end as a share of the row's total, named with the total and a legend", async () => {
    const { container } = renderStacked();
    const root = container.querySelector('[data-slot="cell-bar"]');
    expect(root?.getAttribute("data-variant")).toBe("stacked");
    expect(root?.className).toContain("extra");
    expect(screen.getByRole("img", { name: "Total 100: Email 40, Chat 35, Phone 25" })).toBeDefined();
    const parts = segments(container);
    expect(parts.map((part) => [part.style.insetInlineStart, part.style.width])).toEqual([
      ["0%", "40%"],
      ["40%", "35%"],
      ["75%", "25%"],
    ]);
    expect(screen.getByText("100").getAttribute("aria-hidden")).toBe("true");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("gives each part a chart slot's colour and pattern, by position or its own slot", () => {
    const row: Team = {
      ...SUPPORT,
      channels: [
        { label: "Email", value: 1 },
        { label: "Chat", value: 1, slot: "chart-4" },
        { label: "Phone", value: 1 },
      ],
    };
    const { container } = renderStacked(BY_CHANNEL, row);
    const parts = segments(container);
    expect(parts.map((part) => part.getAttribute("data-chart-slot"))).toEqual(["chart-1", "chart-4", "chart-3"]);
    expect(parts.at(0)?.className).toContain("bg-chart-1");
    expect(parts.at(0)?.style.backgroundImage).toBe("");
    expect(parts.at(1)?.style.backgroundImage).toContain("repeating-linear-gradient");
    expect(parts.at(0)?.className).toContain("border-e");
  });

  it("draws against the column's or the row's maximum, so rows compare, and cuts a stack past it", () => {
    const { container, unmount } = renderStacked({ ...BY_CHANNEL, max: 200 });
    expect(segments(container).map((part) => part.style.width)).toEqual(["20%", "17.5%", "12.5%"]);
    unmount();
    const perRow = renderStacked({ ...BY_CHANNEL, max: 1000, maxFor: () => 50 });
    expect(segments(perRow.container).map((part) => part.style.width)).toEqual(["80%", "20%"]);
  });

  it("draws nothing for parts of zero, writes them in the legend, and can hide the total", () => {
    const row: Team = {
      ...SUPPORT,
      channels: [
        { label: "Email", value: 0 },
        { label: "Chat", value: 0 },
      ],
    };
    const { container } = renderStacked({ ...BY_CHANNEL, showValue: false, format: { minimumFractionDigits: 1 } }, row);
    expect(segments(container)).toHaveLength(0);
    expect(screen.getByRole("img", { name: "Total 0.0: Email 0.0, Chat 0.0" })).toBeDefined();
    expect(screen.queryByText("0.0")).toBeNull();
  });

  it("shows the empty placeholder for no parts, and the invalid one for parts or a maximum it cannot draw", () => {
    const { unmount } = renderStacked(BY_CHANNEL, { ...SUPPORT, channels: [] });
    expect(screen.getByText("No value")).toBeDefined();
    unmount();
    const invalid: readonly (readonly BarSegment[])[] = [
      [{ label: "Refunds", value: -5 }],
      [{ label: "Odd", value: Number.NaN }],
      [{ label: "", value: 1 }],
      Array.from({ length: 13 }, (_, index): BarSegment => ({ label: `P${String(index)}`, value: 1 })),
    ];
    for (const channels of invalid) {
      const { unmount: done } = renderStacked(BY_CHANNEL, { ...SUPPORT, channels });
      expect(screen.getByText("Invalid value")).toBeDefined();
      done();
    }
    renderStacked({ ...BY_CHANNEL, max: 0 });
    expect(screen.getByText("Invalid value")).toBeDefined();
  });

  it("sizes the track to each density", () => {
    const widths: Record<DataTableCellDensity, string> = { compact: "64px", default: "80px", spacious: "96px" };
    for (const density of DATA_TABLE_CELL_DENSITIES) {
      const { unmount } = renderStacked(BY_CHANNEL, SUPPORT, density);
      expect(screen.getByRole("img").style.width).toBe(widths[density]);
      unmount();
    }
  });

  it("places the parts with logical offsets in a right-to-left table", async () => {
    const { container } = render(
      <div dir="rtl">
        <BarCell row={SUPPORT} value={null} config={BY_CHANNEL} />
      </div>,
    );
    expect(segments(container).at(1)?.style.insetInlineStart).toBe("40%");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("names the stack in the provider's language", () => {
    render(
      <UiKitLabelsProvider labels={UI_KIT_LANGUAGE_PACKS.ms}>
        <BarCell row={SUPPORT} value={null} config={BY_CHANNEL} />
      </UiKitLabelsProvider>,
    );
    expect(screen.getByRole("img", { name: "Jumlah 100: Email 40, Chat 35, Phone 25" })).toBeDefined();
  });

  it("renders on the server and hydrates without a mismatch", () => {
    const report = renderOnServerThenHydrate(<BarCell row={SUPPORT} value={null} config={BY_CHANNEL} />);
    expect(report.html).toContain('aria-label="Total 100: Email 40, Chat 35, Phone 25"');
    expect(report.recoverableErrors).toBe(0);
    expect(report.consoleErrors).toBe(0);
    report.unmount();
  });
});
