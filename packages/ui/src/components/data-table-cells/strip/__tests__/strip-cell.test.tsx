import { DataTableCellFormatProvider } from "@repo/ui/components/data-table-cells/shared/cell-format-context";
import { DATA_TABLE_CELL_DENSITIES, type DataTableCellDensity } from "@repo/ui/components/data-table-cells/shared/cell-types";
import {
  StripCell,
  type StripCellConfig,
  type StripImage,
  type StripImagesCellConfig,
  type StripSpanCellConfig,
  type StripSwarmCellConfig,
  type StripTile,
} from "@repo/ui/components/data-table-cells/strip/strip-cell";
import { UiKitLabelsProvider } from "@repo/ui/components/ui-kit-labels-provider";
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels/all-language-packs";
import { cleanup, render, screen, type RenderResult } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { accessibilityViolations } from "../../../../../test/axe";
import { renderOnServerThenHydrate } from "../../../../../test/server-render";

afterEach(() => {
  cleanup();
});

interface Line {
  readonly name: string;
  readonly weeks: readonly StripTile[];
  readonly people: readonly StripImage[];
  readonly lots: readonly number[];
  readonly startAt: number | null;
  readonly endAt: number | null;
  readonly late: boolean;
}

const PROMOTION: StripTile = { label: "Promotion", tone: "info", fill: "solid" };
const NO_PROMOTION: StripTile = { label: "No promotion", tone: "muted", fill: "outline" };
const NEW_YEAR_2027 = Date.UTC(2026, 11, 31, 16);
const DAY_MS = 86_400_000;

const LINE: Line = {
  name: "Snacks",
  weeks: [NO_PROMOTION, PROMOTION, PROMOTION, NO_PROMOTION, { label: "Planned", tone: "warning", fill: "soft" }],
  people: [{ label: "Siti Aminah", image: "https://example.com/siti.png" }, { label: "Wei Ling" }, { label: "Arun Kumar" }],
  lots: [45, 98, 72, 72, Number.NaN],
  startAt: NEW_YEAR_2027,
  endAt: NEW_YEAR_2027 + 30 * DAY_MS,
  late: false,
};

const TILES: StripCellConfig<Line> = { tiles: (line) => line.weeks };
const IMAGES: StripImagesCellConfig<Line> = { variant: "images", images: (line) => line.people };
const SWARM: StripSwarmCellConfig<Line> = { variant: "swarm", points: (line) => line.lots, min: 0, max: 100 };
const SPAN: StripSpanCellConfig<Line> = {
  variant: "span",
  start: (line) => line.startAt,
  end: (line) => line.endAt,
  min: NEW_YEAR_2027 - 31 * DAY_MS,
  max: NEW_YEAR_2027 + 59 * DAY_MS,
  format: { type: "date" },
};

/** Renders one strip cell. */
function renderStrip(config: StripCellConfig<Line>, row: Line = LINE, density?: DataTableCellDensity): RenderResult {
  return render(
    <DataTableCellFormatProvider locale="en-MY" timeZone="Asia/Kuala_Lumpur">
      <StripCell row={row} value={null} config={config} density={density} className="extra" />
    </DataTableCellFormatProvider>,
  );
}

/** The element marked with `slot` inside `container`, or `null`. */
function slot(container: HTMLElement, name: string): HTMLElement | null {
  return container.querySelector(`[data-slot="${name}"]`);
}

/** Every element marked with `slot` inside `container`. */
function slots(container: HTMLElement, name: string): readonly Element[] {
  return [...container.querySelectorAll(`[data-slot="${name}"]`)];
}

describe("StripCell's tiles", () => {
  it("draws a tile per period, named with a count of each state", async () => {
    const { container } = renderStrip(TILES);
    const root = slot(container, "cell-strip");
    expect(root?.getAttribute("data-variant")).toBe("tiles");
    expect(root?.className).toContain("extra");
    expect(screen.getByRole("img", { name: "5 items: No promotion 2, Promotion 2, Planned" })).toBeDefined();
    const tiles = slots(container, "cell-strip-tile");
    expect(tiles.map((tile) => tile.getAttribute("data-fill"))).toEqual(["outline", "solid", "solid", "outline", "soft"]);
    expect(tiles.at(0)?.className).toContain("border-current");
    expect(tiles.at(0)?.className).toContain("text-muted-foreground");
    expect(tiles.at(1)?.className).toContain("bg-info-foreground");
    expect(tiles.at(4)?.className).toContain("bg-warning-soft");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("gives a tile with no tone or fill a solid neutral look", () => {
    const { container } = renderStrip({ tiles: () => [{ label: "Done" }] });
    expect(screen.getByRole("img", { name: "1 item: Done" })).toBeDefined();
    expect(slot(container, "cell-strip-tile")?.className).toContain("bg-foreground");
    expect(slot(container, "cell-strip-tile")?.getAttribute("data-fill")).toBe("solid");
  });

  it("shrinks the tiles to fit a long period, and reads no more than 120", () => {
    const year = Array.from({ length: 52 }, (_, week): StripTile => (week % 4 === 0 ? PROMOTION : NO_PROMOTION));
    const { container, unmount } = renderStrip({ tiles: () => year });
    expect((slot(container, "cell-strip-tile")?.style.width ?? "").endsWith("px")).toBe(true);
    expect(slot(container, "cell-strip-tile")?.style.width).toBe("2px");
    expect(screen.getByRole("img", { name: "52 items: Promotion 13, No promotion 39" })).toBeDefined();
    unmount();
    const decade = Array.from({ length: 520 }, (): StripTile => PROMOTION);
    const long = renderStrip({ tiles: () => decade });
    expect(slots(long.container, "cell-strip-tile")).toHaveLength(120);
  });

  it("shows the empty placeholder for a row with no tiles", () => {
    renderStrip({ variant: "tiles", tiles: () => [] });
    expect(screen.getByText("No value")).toBeDefined();
  });
});

describe("StripCell's images", () => {
  it("shows each name's image or initials, named together", async () => {
    const { container } = renderStrip(IMAGES);
    expect(slot(container, "cell-strip")?.getAttribute("data-variant")).toBe("images");
    expect(screen.getByRole("img", { name: "3 items: Siti Aminah, Wei Ling, Arun Kumar" })).toBeDefined();
    expect(slots(container, "cell-strip-image").map((image) => image.textContent)).toEqual(["SA", "WL", "AK"]);
    expect(slots(container, "cell-strip-image").at(0)?.className).toContain("rounded-full");
    expect(screen.queryByRole("button")).toBeNull();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("refuses an unsafe image, so the initials show", () => {
    const { container } = renderStrip({ variant: "images", images: () => [{ label: "Eve Tan", image: "javascript:alert(1)" }] });
    expect(container.querySelector("img")).toBeNull();
    expect(slot(container, "cell-strip-image")?.textContent).toBe("ET");
  });

  it("folds the images past the limit into +N, and uses square tiles for things", async () => {
    const { container } = renderStrip({ ...IMAGES, maxVisible: 1, shape: "square" } satisfies StripImagesCellConfig<Line>);
    expect(slots(container, "cell-strip-image")).toHaveLength(1);
    expect(slot(container, "cell-strip-image")?.className).toContain("rounded-md");
    const more = screen.getByRole("button", { name: "2 more: Wei Ling, Arun Kumar" });
    expect(more.textContent).toBe("+2");
    await userEvent.hover(more);
    expect(await screen.findByText("Wei Ling, Arun Kumar")).toBeDefined();
  });

  it("shows four by default, ignores a limit that is not a whole number, and skips nameless images", () => {
    const crowd = ["A B", "C D", "E F", "G H", "I J", ""].map((label): StripImage => ({ label }));
    renderStrip({ variant: "images", images: () => crowd, maxVisible: 2.5 });
    expect(screen.getByRole("button", { name: "1 more: I J" })).toBeDefined();
    cleanup();
    renderStrip({ variant: "images", images: () => [{ label: "" }] });
    expect(screen.getByText("No value")).toBeDefined();
  });
});

describe("StripCell's swarm", () => {
  it("draws each finite point as a dot on the shared axis, named with its range and the axis", async () => {
    const { container } = renderStrip(SWARM);
    expect(slot(container, "cell-strip")?.getAttribute("data-variant")).toBe("swarm");
    const swarm = screen.getByRole("img", { name: "4 marks from 45 to 98, on a scale of 0 to 100" });
    expect(swarm.getAttribute("class")).toContain("rtl:-scale-x-100");
    expect(swarm.getAttribute("class")).toContain("text-info-foreground");
    expect(swarm.getAttribute("width")).toBe("160");
    const dots = slots(container, "cell-strip-dot");
    expect(dots).toHaveLength(4);
    expect(dots.map((dot) => dot.getAttribute("cy"))).toEqual(["9", "9", "4", "9"]);
    expect(slot(container, "cell-strip-threshold")).toBeNull();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("draws a threshold line and takes a per-row tone and the column's format", () => {
    const { container } = renderStrip({
      ...SWARM,
      threshold: 70,
      tone: "neutral",
      toneFor: (line) => (line.late ? "danger" : null),
      format: { type: "percentage", input: "percent" },
    } satisfies StripSwarmCellConfig<Line>);
    expect(slot(container, "cell-strip-threshold")?.getAttribute("x1")).toBe(String(3.5 + 0.7 * 153));
    expect(screen.getByRole("img", { name: "4 marks from 45% to 98%, on a scale of 0% to 100%" })).toBeDefined();
    expect(screen.getByRole("img").getAttribute("class")).toContain("text-info-foreground");
    cleanup();
    renderStrip({ ...SWARM, toneFor: (line) => (line.late ? "danger" : null) } satisfies StripSwarmCellConfig<Line>, {
      ...LINE,
      late: true,
    });
    expect(screen.getByRole("img").getAttribute("class")).toContain("text-destructive-foreground");
  });

  it("shows the empty placeholder for no finite points, and the invalid one for an axis it cannot draw", () => {
    const { unmount } = renderStrip({ ...SWARM, points: () => [Number.NaN] });
    expect(screen.getByText("No value")).toBeDefined();
    unmount();
    renderStrip({ ...SWARM, min: 100, max: 0 });
    expect(screen.getByText("Invalid value")).toBeDefined();
  });
});

describe("StripCell's span", () => {
  it("draws the span on the shared axis from its start, named with both ends in the column's format", async () => {
    const { container } = renderStrip(SPAN);
    expect(slot(container, "cell-strip")?.getAttribute("data-variant")).toBe("span");
    expect(screen.getByRole("img", { name: "From 1 Jan 2027 to 31 Jan 2027" })).toBeDefined();
    const fill = slot(container, "cell-strip-span-fill");
    expect(Number.parseFloat(fill?.style.insetInlineStart ?? "")).toBeCloseTo((31 / 90) * 100, 3);
    expect(fill?.className).toContain("text-info-foreground");
    expect(slot(container, "cell-strip-marker")).toBeNull();
    expect(slot(container, "cell-strip-span")?.style.width).toBe("160px");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("draws a marker such as today, clamps a span off the axis, and writes plain numbers by default", () => {
    const { container } = renderStrip({
      variant: "span",
      start: () => -10,
      end: () => 50,
      min: 0,
      max: 100,
      marker: 25,
    });
    expect(screen.getByRole("img", { name: "From -10 to 50" })).toBeDefined();
    expect(slot(container, "cell-strip-span-fill")?.style.insetInlineStart).toBe("0%");
    expect(slot(container, "cell-strip-marker")?.style.insetInlineStart).toBe("calc(25% - 1px)");
  });

  it("shows the empty placeholder without both ends, and the invalid one for a backwards span or axis", () => {
    const { unmount } = renderStrip({ ...SPAN, end: () => null });
    expect(screen.getByText("No value")).toBeDefined();
    unmount();
    const backwards = renderStrip({
      ...SPAN,
      start: (line) => line.endAt,
      end: (line) => line.startAt,
    } satisfies StripSpanCellConfig<Line>);
    expect(screen.getByText("Invalid value")).toBeDefined();
    backwards.unmount();
    renderStrip({ ...SPAN, min: 5, max: 5 });
    expect(screen.getByText("Invalid value")).toBeDefined();
  });
});

describe("StripCell's densities, direction, language and server render", () => {
  it("sizes every variant to each density", () => {
    const tiles: Record<DataTableCellDensity, string> = { compact: "8px", default: "10px", spacious: "12px" };
    const widths: Record<DataTableCellDensity, string> = { compact: "128", default: "160", spacious: "192" };
    const avatars: Record<DataTableCellDensity, string> = { compact: "size-5", default: "size-6", spacious: "size-8" };
    for (const density of DATA_TABLE_CELL_DENSITIES) {
      const tile = renderStrip(TILES, LINE, density);
      expect(slot(tile.container, "cell-strip-tile")?.style.height).toBe(tiles[density]);
      expect(slot(tile.container, "cell-strip")?.className).toContain(density === "compact" ? "text-xs" : "text-sm");
      tile.unmount();
      const swarm = renderStrip(SWARM, LINE, density);
      expect(screen.getByRole("img").getAttribute("width")).toBe(widths[density]);
      swarm.unmount();
      const image = renderStrip(IMAGES, LINE, density);
      expect(slot(image.container, "cell-strip-image")?.className).toContain(avatars[density]);
      image.unmount();
    }
  });

  it("runs with the reading direction in a right-to-left table", async () => {
    const { container } = render(
      <div dir="rtl">
        <StripCell row={LINE} value={null} config={TILES} />
        <StripCell row={LINE} value={null} config={{ ...SPAN, marker: NEW_YEAR_2027 }} />
      </div>,
    );
    expect(slot(container, "cell-strip-tiles")?.className).toContain("inline-flex");
    expect(slot(container, "cell-strip-span-fill")?.style.insetInlineStart).not.toBe("");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("names the strip in the provider's language", () => {
    render(
      <UiKitLabelsProvider labels={UI_KIT_LANGUAGE_PACKS.ms}>
        <StripCell row={LINE} value={null} config={SWARM} />
      </UiKitLabelsProvider>,
    );
    expect(screen.getByRole("img", { name: "4 tanda dari 45 ke 98, pada skala 0 hingga 100" })).toBeDefined();
  });

  it("renders every variant on the server and hydrates without a mismatch", () => {
    const report = renderOnServerThenHydrate(
      <DataTableCellFormatProvider locale="en-MY" timeZone="Asia/Kuala_Lumpur">
        <StripCell row={LINE} value={null} config={TILES} />
        <StripCell row={LINE} value={null} config={{ ...IMAGES, maxVisible: 2 }} />
        <StripCell row={LINE} value={null} config={SWARM} />
        <StripCell row={LINE} value={null} config={SPAN} />
      </DataTableCellFormatProvider>,
    );
    expect(report.html).toContain("From 1 Jan 2027 to 31 Jan 2027");
    expect(report.recoverableErrors).toBe(0);
    expect(report.consoleErrors).toBe(0);
    report.unmount();
  });
});
