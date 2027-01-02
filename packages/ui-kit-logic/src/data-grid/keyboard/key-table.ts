// The keyboard documentation, generated from the map: one row per action, with its keys as Windows and Linux show them
// and as macOS shows them. `SPREADSHEET.md` holds the rendered table, and a test compares the two.

import type { GridPlatform } from "./grid-platform";
import { GRID_KEY_BINDINGS, type GridKeyBinding } from "./key-map";

/** One row of the table. */
export interface GridKeyTableRow {
  readonly action: string;
  readonly other: readonly string[];
  readonly mac: readonly string[];
}

const KEY_LABELS: Readonly<Record<GridPlatform, ReadonlyMap<string, string>>> = {
  other: new Map([
    ["ArrowUp", "↑"],
    ["ArrowDown", "↓"],
    ["ArrowLeft", "←"],
    ["ArrowRight", "→"],
    ["PageUp", "Page Up"],
    ["PageDown", "Page Down"],
    ["Escape", "Esc"],
    [" ", "Space"],
  ]),
  mac: new Map([
    ["ArrowUp", "↑"],
    ["ArrowDown", "↓"],
    ["ArrowLeft", "←"],
    ["ArrowRight", "→"],
    ["PageUp", "Page Up"],
    ["PageDown", "Page Down"],
    ["Enter", "Return"],
    ["Escape", "Esc"],
    ["Delete", "⌦"],
    ["Backspace", "⌫"],
    [" ", "Space"],
  ]),
};

/** How a platform writes one binding: `Ctrl+Shift+Z` elsewhere, `⌘⇧Z` on a Mac. */
export function formatGridKeyBinding(binding: GridKeyBinding, platform: GridPlatform): string {
  const key = KEY_LABELS[platform].get(binding.key) ?? (binding.key.length === 1 ? binding.key.toUpperCase() : binding.key);
  if (platform === "mac") {
    return `${binding.modifier ? "⌘" : ""}${binding.shift ? "⇧" : ""}${key}`;
  }
  return [...(binding.modifier ? ["Ctrl"] : []), ...(binding.shift ? ["Shift"] : []), key].join("+");
}

/** The table's rows, one per action in the map's order. */
export function gridKeyTableRows(bindings: readonly GridKeyBinding[] = GRID_KEY_BINDINGS): readonly GridKeyTableRow[] {
  const rows = new Map<string, { readonly other: string[]; readonly mac: string[] }>();
  for (const binding of bindings) {
    const row = rows.get(binding.action) ?? { other: [], mac: [] };
    row.other.push(formatGridKeyBinding(binding, "other"));
    row.mac.push(formatGridKeyBinding(binding, "mac"));
    rows.set(binding.action, row);
  }
  return [...rows].map(([action, row]): GridKeyTableRow => ({ action, other: row.other, mac: row.mac }));
}

/** A table cell of keys: each in backticks. */
function keyCell(list: readonly string[]): string {
  return list.map((key) => `\`${key}\``).join(", ");
}

/** The table as Markdown: Action, Windows and Linux, macOS; each key in backticks. */
export function renderGridKeyTable(bindings: readonly GridKeyBinding[] = GRID_KEY_BINDINGS): string {
  const lines = gridKeyTableRows(bindings).map((row) => `| ${row.action} | ${keyCell(row.other)} | ${keyCell(row.mac)} |`);
  return ["| Action | Windows and Linux | macOS |", "| --- | --- | --- |", ...lines].join("\n");
}
