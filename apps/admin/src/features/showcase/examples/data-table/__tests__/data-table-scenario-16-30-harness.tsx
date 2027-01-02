// What the tests of the Advanced scenarios 16 to 30 share: the app's providers, jsdom's missing browser parts, a
// watch on the console (an example must log no error), and axe over what was drawn (answer 58).
import { render, screen, within, type RenderResult } from "@testing-library/react";
import type * as React from "react";
import { afterEach, beforeEach, expect, vi, type MockInstance } from "vite-plus/test";

import { accessibilityViolations, type AccessibilityViolation } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

/** Installs the shims and the console watch for every test of the file that calls it. */
export function useScenarioHarness(): void {
  installJsdomUiShims();
  let errors: MockInstance<(...data: readonly object[]) => void> | null = null;
  beforeEach((): void => {
    errors = vi.spyOn(console, "error");
  });
  afterEach((): void => {
    expect(errors?.mock.calls ?? []).toEqual([]);
    errors?.mockRestore();
  });
}

/** Renders an example inside the app's providers. */
export function renderScenario(element: React.ReactElement): RenderResult {
  return render(element, { wrapper: UiKitTestProviders });
}

/** The serious or critical accessibility problems of the whole page. */
export async function pageViolations(): Promise<readonly AccessibilityViolation[]> {
  return accessibilityViolations(document.body);
}

/** The table, grid or treegrid (a grouped table) named `name`. */
export function tableNamed(name: string): HTMLElement {
  return screen.queryByRole("grid", { name }) ?? screen.queryByRole("treegrid", { name }) ?? screen.getByRole("table", { name });
}

/** The body rows' ids, in the order they are drawn. */
export function rowIds(table: HTMLElement): string[] {
  return [...table.querySelectorAll("tbody tr[data-row-id]")].map((row): string => row.getAttribute("data-row-id") ?? "");
}

/** One cell of a plain DataTable, by row id and column id. */
export function bodyCell(table: HTMLElement, rowId: string, columnId: string): HTMLElement {
  const found = table.querySelector<HTMLElement>(`tr[data-row-id="${rowId}"] [data-column-id="${columnId}"]`);
  if (found === null) throw new Error(`No cell ${rowId} / ${columnId}`);
  return found;
}

/** The key-figure tile whose id is `id`. */
export function kpiTile(id: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(`[data-kpi-id="${id}"]`);
  if (found === null) throw new Error(`No key figure ${id}`);
  return found;
}

/** The key figures' tiles' labels, in order, inside the band named `name`. */
export function kpiLabels(name: string): string[] {
  const band = screen.getByRole("region", { name });
  return within(band)
    .getAllByRole("listitem")
    .map((item): string => item.querySelector("[data-kpi-id]")?.getAttribute("data-kpi-id") ?? "");
}
