import { readFileSync } from "node:fs";

import { describe, expect, it } from "vite-plus/test";

import { gridKeyTableRows } from "../key-table";

const DOC = new URL("../../../../../ui/docs/data-grid/SPREADSHEET.md", import.meta.url);
const START = "<!-- grid-keyboard-table:start -->";
const END = "<!-- grid-keyboard-table:end -->";

/** The table between the markers, as trimmed cells per row, without the header and divider rows. */
function documentedRows(markdown: string): string[][] {
  const start = markdown.indexOf(START);
  const end = markdown.indexOf(END);
  return markdown
    .slice(start + START.length, end)
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("|"))
    .slice(2)
    .map((line) =>
      line
        .slice(1, -1)
        .split("|")
        .map((cell) => cell.trim()),
    );
}

describe("the keyboard table in SPREADSHEET.md", () => {
  it("is the table generated from the key map", () => {
    const markdown = readFileSync(DOC, "utf8");
    expect(markdown.includes(START) && markdown.includes(END)).toBe(true);
    const generated = gridKeyTableRows().map((row) => [
      row.action,
      row.other.map((key) => `\`${key}\``).join(", "),
      row.mac.map((key) => `\`${key}\``).join(", "),
    ]);
    expect(documentedRows(markdown)).toEqual(generated);
  });
});
