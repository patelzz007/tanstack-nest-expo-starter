// @vitest-environment jsdom
// Scenario 11, Factory Scorecard, used: the factories open ranked by spend with the band of key figures, sorting by
// OTIF reorders them, the search and a next-buy call narrow the band, the Export menu writes the scorecard, the OTIF
// tone and the call's badge follow the goal, and axe finds nothing serious.
import { FACTORY_OTIF_GOAL, type FactoryRow, FactoryRowSchema } from "@repo/contracts/showcase";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  FACTORY_DATASET,
  callVariant,
  DataTableScenario11Example,
  otifTone,
} from "@/features/showcase/examples/data-table/data-table-scenario-11";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { renderOver, storedApi, storedRows } from "./data-table-scenario-api";
import { csvLines, exportFile, memoryExportSink } from "./data-table-wiring-test-kit";

const FACTORIES = storedRows(FACTORY_DATASET, FactoryRowSchema);

/** The first factory of the ranking. */
function topFactory(): FactoryRow {
  const first = FACTORIES.at(0);
  if (first === undefined) throw new Error("no factories");
  return first;
}

/** The figure a KPI card of the band shows. */
function figure(id: string): string {
  const card = document.querySelector(`[data-kpi-id="${id}"]`);
  if (card === null) throw new Error(`no KPI ${id}`);
  return card.textContent;
}

let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach((): void => {
  consoleError = vi.spyOn(console, "error");
});

afterEach((): void => {
  cleanup();
  expect(consoleError).not.toHaveBeenCalled();
  consoleError.mockRestore();
});

describe("DataTableScenario11Example", () => {
  installJsdomUiShims();

  it("draws the factories ranked by spend, with the key figures and no serious accessibility issue", async () => {
    await renderOver(storedApi(FACTORY_DATASET), <DataTableScenario11Example />);
    expect(screen.getByRole("grid", { name: "Factory scorecard" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Key figures of the factories shown" })).toBeTruthy();
    const below = FACTORIES.filter((factory) => factory.otif < FACTORY_OTIF_GOAL).length;
    expect(figure("below-goal")).toContain(String(below));
    const spend = screen.getByRole("columnheader", { name: /Spend/u });
    expect(spend.getAttribute("aria-sort")).toBe("descending");
    const [, firstBodyRow] = screen.getAllByRole("row");
    expect(firstBodyRow?.textContent).toContain(topFactory().factory);
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("sorts by OTIF, highest first", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(FACTORY_DATASET), <DataTableScenario11Example />);
    const header = screen.getByRole("columnheader", { name: /OTIF/u });
    await user.click(within(header).getByRole("button", { name: /^OTIF/u }));
    await waitFor((): void => {
      expect(header.getAttribute("aria-sort")).toBe("descending");
    });
    const best = FACTORIES.toSorted((left, right) => right.otif - left.otif).at(0);
    const [, firstBodyRow] = screen.getAllByRole("row");
    expect(firstBodyRow?.textContent).toContain(best?.factory ?? "");
  });

  it("rolls the band up over the factories the search leaves", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(FACTORY_DATASET), <DataTableScenario11Example />);
    const top = topFactory();
    await user.type(screen.getByRole("searchbox", { name: "Search rows" }), top.factory);
    const matching = FACTORIES.filter((factory) => factory.factory.includes(top.factory));
    const below = matching.filter((factory) => factory.otif < FACTORY_OTIF_GOAL).length;
    await waitFor((): void => {
      expect(screen.getAllByRole("row")).toHaveLength(matching.length + 1);
    });
    // The API works the figure out again over the factories the search leaves.
    await waitFor((): void => {
      expect(figure("below-goal")).toContain(String(below));
    });
  });

  it("shows every factory of one next-buy call from its preset", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(FACTORY_DATASET), <DataTableScenario11Example />);
    const exits = FACTORIES.filter((factory) => factory.call === "Exit");
    await user.click(within(screen.getByRole("group", { name: "Next-buy call" })).getByRole("button", { name: "Exit" }));
    await waitFor((): void => {
      expect(screen.getAllByRole("row")).toHaveLength(exits.length + 1);
    });
    await waitFor((): void => {
      expect(figure("below-goal")).toContain(String(exits.filter((factory) => factory.otif < FACTORY_OTIF_GOAL).length));
    });
  });

  it("exports the scorecard shown as CSV, one line per factory", async () => {
    const user = userEvent.setup();
    const sink = memoryExportSink();
    await renderOver(storedApi(FACTORY_DATASET), <DataTableScenario11Example exportSink={sink} />);
    const { file, message } = await exportFile(user, sink, "CSV");
    expect(file?.name).toBe("Factory scorecard.csv");
    expect(message).toBe(`Saved Factory scorecard.csv with ${String(FACTORIES.length)} rows.`);
    const [header, ...lines] = csvLines(file);
    expect(header).toContain("Rank,Factory,Country");
    expect(lines).toHaveLength(FACTORIES.length);
  });
});

describe("the factory tones", () => {
  it("tint OTIF green at the goal, amber within three points and red further below", () => {
    const top = topFactory();
    expect(otifTone({ ...top, otif: FACTORY_OTIF_GOAL })).toBe("success");
    expect(otifTone({ ...top, otif: FACTORY_OTIF_GOAL - 2 })).toBe("warning");
    expect(otifTone({ ...top, otif: FACTORY_OTIF_GOAL - 10 })).toBe("danger");
  });

  it("give every next-buy call its badge", () => {
    expect(callVariant("Increase")).toBe("success");
    expect(callVariant("Hold")).toBe("info");
    expect(callVariant("Reduce")).toBe("warning");
    expect(callVariant("Exit")).toBe("destructive");
  });
});
