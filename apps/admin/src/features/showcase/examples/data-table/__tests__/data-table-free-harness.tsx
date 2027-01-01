// What the free examples' tests share (owner answer 4): render an example as the showcase does, fail on any console
// error or warning it logs, read the body rows and their cells, and run axe over it (answer 58).

import { render, screen, within, type RenderResult } from "@testing-library/react";
import type * as React from "react";
import { afterEach, beforeEach, expect, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

/**
 * Installs the jsdom shims and, around every test, watches the console: an example that logs an error or a warning
 * (a React key warning, a grid configuration warning) fails its test. Call once per `describe`.
 */
export function watchFreeExamples(): void {
  installJsdomUiShims();
  beforeEach((): void => {
    vi.spyOn(console, "error");
    vi.spyOn(console, "warn");
  });
  afterEach((): void => {
    const errors = vi.mocked(console.error).mock.calls;
    const warnings = vi.mocked(console.warn).mock.calls;
    vi.mocked(console.error).mockRestore();
    vi.mocked(console.warn).mockRestore();
    expect(errors, "console errors").toEqual([]);
    expect(warnings, "console warnings").toEqual([]);
  });
}

/** Renders an example inside the providers the app's root gives it. */
export function renderFree(Example: () => React.JSX.Element): RenderResult {
  return render(<Example />, { wrapper: UiKitTestProviders });
}

/** The table named `name`, whichever ARIA model it has: a plain table, a grid or a treegrid. */
export function tableNamed(name: string): HTMLElement {
  const found = [
    screen.queryByRole("table", { name }),
    screen.queryByRole("grid", { name }),
    screen.queryByRole("treegrid", { name }),
  ].find((element): element is HTMLElement => element !== null);
  if (found === undefined) {
    throw new Error(`no table named ${name}`);
  }
  return found;
}

/** The body rows of the table (or grid) named `name`: the rows of its `tbody` elements, pinned ones included. */
export function bodyRows(name: string): HTMLElement[] {
  const table = tableNamed(name);
  return Array.from(table.querySelectorAll<HTMLElement>("tbody tr[data-row-id]"));
}

/** The ids of the body rows of the table named `name`, in display order. */
export function rowIds(name: string): string[] {
  return bodyRows(name).map((row): string => row.dataset["rowId"] ?? "");
}

/** The text of the cell of `columnId` in the body row `rowId`. */
export function cellText(rowId: string, columnId: string): string {
  const cell = document.querySelector(`tr[data-row-id="${rowId}"] [data-column-id="${columnId}"]`);
  if (cell === null) {
    throw new Error(`no cell ${rowId} / ${columnId}`);
  }
  return cell.textContent;
}

/** The column header named `name` of the table named `table`. */
export function header(table: string, name: string | RegExp): HTMLElement {
  return within(tableNamed(table)).getByRole("columnheader", { name });
}

/** Expects no serious or critical axe finding in what is rendered. */
export async function expectAccessible(container: HTMLElement = document.body): Promise<void> {
  expect(await accessibilityViolations(container)).toEqual([]);
}
