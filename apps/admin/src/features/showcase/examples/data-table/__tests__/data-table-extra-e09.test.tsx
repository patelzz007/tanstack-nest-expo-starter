// @vitest-environment jsdom
// Extra scenario E9, Risk register: rendered from its seeded risks, grouped by category with the average scores, a
// category opened, high scores marked by the conditional formatting, a likelihood, an impact and a status changed in
// place, and an axe scan with no console error.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  applyRiskEdit,
  DataTableExtraE09Example,
  rescoreRisk,
  riskRatingOf,
  riskStatusOf,
  riskToneOf,
  RISK_RULES,
} from "@/features/showcase/examples/data-table/data-table-extra-e09";
import { riskRegisterDataset, type RiskRow } from "@/features/showcase/sample-data/data-grid";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

const RISKS: readonly RiskRow[] = riskRegisterDataset.rows().toArray();

/** The category that sorts first, whose group starts open. */
const FIRST_CATEGORY = [...new Set(RISKS.map((row) => row.category))].toSorted((left, right) => left.localeCompare(right)).at(0);

/** The first risk, which the interactions edit. */
function firstRisk(): RiskRow {
  const risk = RISKS.at(0);
  if (risk === undefined) {
    throw new Error("no risks");
  }
  return risk;
}

/** The select named `name`. */
function selectNamed(name: string): HTMLSelectElement {
  const found = screen.getByRole("combobox", { name });
  if (!(found instanceof HTMLSelectElement)) {
    throw new Error(`${name} is not a select`);
  }
  return found;
}

/** The text of a risk's first cell drawn by the renderer `slot` (`cell-heatmap` is its score, `cell-status` its band). */
function cellText(riskId: string, slot: string): string {
  return document.querySelector(`tr[data-row-id="${riskId}"] [data-slot="${slot}"]`)?.textContent ?? "";
}

afterEach((): void => {
  cleanup();
});

describe("E9 risk register", () => {
  installJsdomUiShims();
  const errors = vi.fn();

  beforeEach((): void => {
    errors.mockReset();
    vi.spyOn(console, "error").mockImplementation(errors);
  });

  afterEach((): void => {
    vi.restoreAllMocks();
  });

  it("groups the risks by category, opens one, and rates and closes a risk in place", async () => {
    render(<DataTableExtraE09Example />, { wrapper: UiKitTestProviders });
    const table = screen.getByRole("table", { name: "Risk register" });
    // The category that sorts first starts open, the others closed; a risk of a closed one opens with it.
    const inFirst = RISKS.filter((row) => row.category === FIRST_CATEGORY).length;
    expect(table.querySelectorAll("tbody tr[data-row-id]")).toHaveLength(inFirst);
    const risk = RISKS.find((row) => row.category !== FIRST_CATEGORY) ?? firstRisk();
    expect(within(table).getByRole("rowheader", { name: new RegExp(`^Category: ${risk.category}`, "u") })).toBeTruthy();

    fireEvent.click(within(table).getByRole("button", { name: `Expand Category: ${risk.category}` }));
    expect(table.querySelectorAll("tbody tr[data-row-id]")).toHaveLength(
      inFirst + RISKS.filter((row) => row.category === risk.category).length,
    );

    fireEvent.change(selectNamed(`Likelihood of ${risk.id}, ${risk.title}`), { target: { value: "5" } });
    fireEvent.change(selectNamed(`Impact of ${risk.id}, ${risk.title}`), { target: { value: "4" } });
    expect(cellText(risk.id, "cell-heatmap")).toContain("20");
    expect(cellText(risk.id, "cell-status")).toContain("High");
    // The conditional formatting marks a high score: strong text in its cell.
    const scoreCell = document.querySelector(`tr[data-row-id="${risk.id}"] [data-slot="cell-heatmap"]`)?.closest("td");
    expect(scoreCell?.className).toContain("font-semibold");

    // Only the ratings 1 to 5 apply.
    fireEvent.change(selectNamed(`Impact of ${risk.id}, ${risk.title}`), { target: { value: "9" } });
    expect(cellText(risk.id, "cell-heatmap")).toContain("20");

    fireEvent.change(selectNamed(`Status of ${risk.id}, ${risk.title}`), { target: { value: "closed" } });
    expect(selectNamed(`Status of ${risk.id}, ${risk.title}`).value).toBe("closed");
    fireEvent.change(selectNamed(`Status of ${risk.id}, ${risk.title}`), { target: { value: "lost" } });
    expect(selectNamed(`Status of ${risk.id}, ${risk.title}`).value).toBe("closed");

    const figures = screen.getByRole("region", { name: "Key figures of the register" });
    const high = RISKS.filter((row) => (row.id === risk.id ? true : row.band === "high")).length;
    expect(figures.querySelector('[data-kpi-id="high"]')?.textContent).toContain(String(high));

    expect(await accessibilityViolations(document.body)).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  });
});

describe("E9's edits", () => {
  it("rescores a risk, keeping its residual score no higher than the new score", () => {
    const risk = { ...firstRisk(), residualScore: 12 };
    expect(rescoreRisk(risk, 1, 2)).toMatchObject({ score: 2, band: "low", residualScore: 2 });
    expect(rescoreRisk(risk, 5, 5)).toMatchObject({ score: 25, band: "high", residualScore: 12 });
  });

  it("applies each edit to the named risk only", () => {
    const risk = firstRisk();
    const likelier = applyRiskEdit(RISKS, { type: "risk.set-likelihood", riskId: risk.id, rating: 3 });
    expect(likelier.at(0)?.score).toBe(3 * risk.impact);
    expect(likelier.slice(1)).toEqual(RISKS.slice(1));
    const worse = applyRiskEdit(RISKS, { type: "risk.set-impact", riskId: risk.id, rating: 2 });
    expect(worse.at(0)?.score).toBe(risk.likelihood * 2);
    const closed = applyRiskEdit(RISKS, { type: "risk.set-status", riskId: risk.id, status: "closed" });
    expect(closed.at(0)?.status).toBe("closed");
  });

  it("reads only real ratings and statuses from a select", () => {
    expect(riskRatingOf("3")).toBe(3);
    expect(riskRatingOf("0")).toBeNull();
    expect(riskStatusOf("accepted")).toBe("accepted");
    expect(riskStatusOf("lost")).toBeNull();
  });

  it("tones each band, and formats both scores by the same thresholds", () => {
    expect([riskToneOf(16), riskToneOf(9), riskToneOf(2)]).toEqual(["danger", "warning", "success"]);
    expect(RISK_RULES.map((rule) => rule.id)).toEqual([
      "score-high",
      "score-medium",
      "residualScore-high",
      "residualScore-medium",
    ]);
  });
});
