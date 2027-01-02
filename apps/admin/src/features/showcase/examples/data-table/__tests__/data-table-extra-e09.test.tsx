// @vitest-environment jsdom
// Extra scenario E9, Risk register: rendered from the API's stored risks, grouped by category with the average scores,
// a category opened, high scores marked by the conditional formatting, a likelihood, an impact and a status changed in
// place and sent to the API, and an axe scan with no console error.
import { type RiskRow, RiskRowSchema } from "@repo/contracts/showcase";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vite-plus/test";

import {
  DataTableExtraE09Example,
  editedRisk,
  rescoreRisk,
  riskBandOf,
  riskChangeOf,
  RISKS_DATASET,
  riskRatingOf,
  riskStatusOf,
  riskToneOf,
  RISK_RULES,
} from "@/features/showcase/examples/data-table/data-table-extra-e09";

import { choose } from "../../../../../../../../packages/ui/test/choose";
import { servedDataset, storedRows } from "./data-table-extra-fixtures";
import { expectAccessible, renderServed, watchFreeExamples } from "./data-table-free-harness";

const RISKS: readonly RiskRow[] = storedRows(RISKS_DATASET, RiskRowSchema);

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

/** The choice (the kit's Select trigger) named `name`. */
function choiceNamed(name: string): HTMLElement {
  return screen.getByRole("combobox", { name });
}

/** The text of a risk's first cell drawn by the renderer `slot` (`cell-heatmap` is its score, `cell-status` its band). */
function cellText(riskId: string, slot: string): string {
  return document.querySelector(`tr[data-row-id="${riskId}"] [data-slot="${slot}"]`)?.textContent ?? "";
}

afterEach((): void => {
  cleanup();
});

describe("E9 risk register", () => {
  watchFreeExamples();

  it("groups the risks by category, opens one, and rates and closes a risk in place, through the API", async () => {
    const user = userEvent.setup();
    const api = servedDataset(RISKS_DATASET);
    const { changes } = await renderServed(DataTableExtraE09Example, "Risk register", api.answer, api.answers);
    const table = screen.getByRole("treegrid", { name: "Risk register" });
    // The category that sorts first starts open, the others closed; a risk of a closed one opens with it.
    const inFirst = RISKS.filter((row) => row.category === FIRST_CATEGORY).length;
    expect(table.querySelectorAll("tbody tr[data-row-id]")).toHaveLength(inFirst);
    const risk = RISKS.find((row) => row.category !== FIRST_CATEGORY) ?? firstRisk();
    expect(within(table).getByRole("rowheader", { name: new RegExp(`^Category: ${risk.category}`, "u") })).toBeTruthy();

    act(() => fireEvent.click(within(table).getByRole("button", { name: `Expand Category: ${risk.category}` })));
    await waitFor((): void =>
      expect(table.querySelectorAll("tbody tr[data-row-id]")).toHaveLength(
        inFirst + RISKS.filter((row) => row.category === risk.category).length,
      ),
    );

    await choose(user, choiceNamed(`Likelihood of ${risk.id}, ${risk.title}`), "5");
    await waitFor((): void => {
      expect(choiceNamed(`Likelihood of ${risk.id}, ${risk.title}`).textContent).toContain("5");
    });
    await choose(user, choiceNamed(`Impact of ${risk.id}, ${risk.title}`), "4");
    await waitFor((): void => {
      expect(cellText(risk.id, "cell-heatmap")).toContain("20");
    });
    expect(changes.at(1)?.change.changes).toMatchObject({ likelihood: 5, impact: 4, score: 20, band: "high" });
    expect(cellText(risk.id, "cell-status")).toContain("High");
    // The conditional formatting marks a high score: strong text in its cell.
    const scoreCell = document.querySelector(`tr[data-row-id="${risk.id}"] [data-slot="cell-heatmap"]`)?.closest("td");
    expect(scoreCell?.className).toContain("font-semibold");

    await choose(user, choiceNamed(`Status of ${risk.id}, ${risk.title}`), "Closed");
    await waitFor((): void => {
      expect(choiceNamed(`Status of ${risk.id}, ${risk.title}`).textContent).toContain("Closed");
    });
    expect(changes.at(2)?.change.changes).toEqual({ status: "closed" });
    // The API counts the high risks again after the rating: one more, unless the risk was high already.
    const high = RISKS.filter((row) => row.band === "high").length + (risk.band === "high" ? 0 : 1);
    await waitFor((): void => {
      const figure = screen.getByRole("region", { name: "Key figures of the register" }).querySelector('[data-kpi-id="high"]');
      expect(figure?.textContent).toContain(String(high));
    });
    await expectAccessible();
  });
});

describe("E9's edits", () => {
  it("rescores a risk, keeping its residual score no higher than the new score", () => {
    const risk = { ...firstRisk(), residualScore: 12 };
    expect(rescoreRisk(risk, 1, 2)).toMatchObject({ score: 2, band: "low", residualScore: 2 });
    expect(rescoreRisk(risk, 5, 5)).toMatchObject({ score: 25, band: "high", residualScore: 12 });
  });

  it("makes each edit the named risk's change, a rating with its new score", () => {
    const risk = firstRisk();
    expect(editedRisk(risk, { type: "risk.set-likelihood", riskId: risk.id, rating: 3 }).score).toBe(3 * risk.impact);
    expect(riskChangeOf(risk, { type: "risk.set-impact", riskId: risk.id, rating: 2 })).toMatchObject({
      datasetId: RISKS_DATASET,
      rowId: risk.id,
      changes: { impact: 2, score: risk.likelihood * 2 },
      version: null,
    });
    expect(riskChangeOf(risk, { type: "risk.set-status", riskId: risk.id, status: "closed" }).changes).toEqual({
      status: "closed",
    });
    expect([riskBandOf(15), riskBandOf(8), riskBandOf(7)]).toEqual(["high", "medium", "low"]);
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
