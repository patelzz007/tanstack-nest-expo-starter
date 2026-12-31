import type { CellScalar } from "@repo/ui-kit-logic";
import { RankCell, type RankCellConfig } from "@repo/ui/components/data-table-cells/rank/rank-cell";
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

interface Factory {
  readonly name: string;
  readonly moved: number | null;
}

const RISER: Factory = { name: "Penang", moved: 2 };
const FALLER: Factory = { name: "Johor", moved: -1 };
const STEADY: Factory = { name: "Kedah", moved: 0 };
const NEW: Factory = { name: "Melaka", moved: null };

const WITH_MOVEMENT: RankCellConfig<Factory> = { movementFor: (factory) => factory.moved };

/** Renders one rank cell. */
function renderRank(
  value: CellScalar,
  config: RankCellConfig<Factory> = {},
  row: Factory = RISER,
  density?: DataTableCellDensity,
): RenderResult {
  return render(<RankCell row={row} value={value} config={config} density={density} className="extra" />);
}

/** The element marked with `slot` inside `container`, or `null`. */
function slot(container: HTMLElement, name: string): HTMLElement | null {
  return container.querySelector(`[data-slot="${name}"]`);
}

describe("RankCell's position", () => {
  it("shows the position and names it", async () => {
    const { container } = renderRank(4);
    const root = slot(container, "cell-rank");
    expect(root?.className).toContain("extra");
    expect(root?.getAttribute("data-medal")).toBe("none");
    expect(screen.getByText("4").getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByText("Rank 4").className).toBe("sr-only");
    expect(slot(container, "cell-rank-medal")).toBeNull();
    expect(slot(container, "cell-rank-movement")).toBeNull();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("writes a large position with the locale's separators", () => {
    render(
      <DataTableCellFormatProvider locale="de-DE">
        <RankCell row={RISER} value={1234} config={{}} />
      </DataTableCellFormatProvider>,
    );
    expect(screen.getByText("Rank 1.234")).toBeDefined();
  });

  it("gives the top three a medal when asked, and nobody else", () => {
    const medals = [1, 2, 3, 4].map((position) => {
      const { container, unmount } = renderRank(position, { medals: true });
      const medal = slot(container, "cell-rank-medal");
      const result = [slot(container, "cell-rank")?.getAttribute("data-medal"), medal?.getAttribute("class") ?? null];
      unmount();
      return result;
    });
    expect(medals).toEqual([
      ["gold", expect.stringContaining("text-tone-yellow")],
      ["silver", expect.stringContaining("text-muted-foreground")],
      ["bronze", expect.stringContaining("text-tone-orange")],
      ["none", null],
    ]);
    renderRank(1, { medals: true });
    expect(screen.getByText("Rank 1, gold medal")).toBeDefined();
  });
});

describe("RankCell's movement", () => {
  it("shows a rise with an up arrow and the places, in the success tone", async () => {
    const { container } = renderRank(3, WITH_MOVEMENT, RISER);
    const movement = slot(container, "cell-rank-movement");
    expect(movement?.getAttribute("data-direction")).toBe("up");
    expect(movement?.className).toContain("text-success-foreground");
    expect(movement?.textContent).toBe("2");
    expect(movement?.querySelector("svg")?.getAttribute("class")).toContain("lucide-arrow-up");
    expect(movement?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByText("Rank 3, up 2 places")).toBeDefined();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("shows a fall with a down arrow in the danger tone, and no change with a dash", () => {
    const { container, unmount } = renderRank(5, WITH_MOVEMENT, FALLER);
    const down = slot(container, "cell-rank-movement");
    expect(down?.getAttribute("data-direction")).toBe("down");
    expect(down?.className).toContain("text-destructive-foreground");
    expect(down?.textContent).toBe("1");
    expect(screen.getByText("Rank 5, down 1 place")).toBeDefined();
    unmount();
    const steady = renderRank(6, WITH_MOVEMENT, STEADY);
    const flat = slot(steady.container, "cell-rank-movement");
    expect(flat?.getAttribute("data-direction")).toBe("flat");
    expect(flat?.className).toContain("text-muted-foreground");
    expect(flat?.textContent).toBe("");
    expect(flat?.querySelector("svg")?.getAttribute("class")).toContain("lucide-minus");
    expect(screen.getByText("Rank 6, no change")).toBeDefined();
  });

  it("shows no movement for a row with none, or one that is not a finite number", () => {
    const { container, unmount } = renderRank(7, WITH_MOVEMENT, NEW);
    expect(slot(container, "cell-rank-movement")).toBeNull();
    expect(screen.getByText("Rank 7")).toBeDefined();
    unmount();
    const broken = renderRank(7, { movementFor: () => Number.NaN });
    expect(slot(broken.container, "cell-rank-movement")).toBeNull();
  });

  it("names the medal and the movement together", () => {
    renderRank(2, { ...WITH_MOVEMENT, medals: true }, RISER);
    expect(screen.getByText("Rank 2, silver medal, up 2 places")).toBeDefined();
  });
});

describe("RankCell's placeholders", () => {
  it("shows the empty placeholder for a missing value", () => {
    renderRank(undefined);
    expect(screen.getByText("No value")).toBeDefined();
  });

  it("shows the invalid placeholder for text, zero, a negative or a fraction", () => {
    for (const value of ["1", 0, -2, 1.5]) {
      const { unmount } = renderRank(value);
      expect(screen.getByText("Invalid value")).toBeDefined();
      unmount();
    }
  });
});

describe("RankCell's densities, direction, language and server render", () => {
  it("sizes the text and icons to each density", () => {
    const icons: Record<DataTableCellDensity, string> = { compact: "size-3", default: "size-3.5", spacious: "size-4" };
    for (const density of DATA_TABLE_CELL_DENSITIES) {
      const { container, unmount } = renderRank(1, { medals: true }, RISER, density);
      expect(slot(container, "cell-rank-medal")?.getAttribute("class")).toContain(icons[density]);
      expect(slot(container, "cell-rank")?.className).toContain(density === "compact" ? "text-xs" : "text-sm");
      unmount();
    }
  });

  it("reads the same in a right-to-left table", async () => {
    const { container } = render(
      <div dir="rtl">
        <RankCell row={RISER} value={1} config={{ ...WITH_MOVEMENT, medals: true }} />
      </div>,
    );
    expect(slot(container, "cell-rank")?.className).toContain("inline-flex");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("names the rank in the provider's language", () => {
    render(
      <UiKitLabelsProvider labels={UI_KIT_LANGUAGE_PACKS["zh-Hans"]}>
        <RankCell row={RISER} value={1} config={{ ...WITH_MOVEMENT, medals: true }} />
      </UiKitLabelsProvider>,
    );
    expect(screen.getByText("第 1 名，金牌，上升 2 位")).toBeDefined();
  });

  it("renders on the server and hydrates without a mismatch", () => {
    const report = renderOnServerThenHydrate(<RankCell row={RISER} value={1} config={{ ...WITH_MOVEMENT, medals: true }} />);
    expect(report.html).toContain("Rank 1, gold medal, up 2 places");
    expect(report.recoverableErrors).toBe(0);
    expect(report.consoleErrors).toBe(0);
    report.unmount();
  });
});
