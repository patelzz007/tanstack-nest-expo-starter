// Cascader example 10's German copy. Every label agrees in number with its count ("1 Land" against "3 Länder"),
// the search placeholder names the level it searches, and the keyboard hint has a sentence for each mode.
import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { labels } from "@/features/showcase/examples/cascader/cascader-10";

const ONE = 1;
const MANY = 3;
const DEPTH = 2;

type SearchLabel = typeof labels.search;

function isSearchFunction(search: SearchLabel): search is Extract<SearchLabel, (parentLabel: string | undefined) => string> {
  return z.instanceof(Function).safeParse(search).success;
}

describe("Cascader10Example labels", () => {
  it("names the searched level, or the whole list at the root", () => {
    const search = labels.search;
    if (!isSearchFunction(search)) {
      throw new Error("search is a function in this example");
    }
    expect(search(undefined)).toBe("Land suchen...");
    expect(search("")).toBe("Land suchen...");
    expect(search("Europa")).toBe("Europa durchsuchen...");
  });

  it("agrees in number with every count", () => {
    expect(labels.itemCount?.(ONE)).toBe("1 Land");
    expect(labels.itemCount?.(MANY)).toBe("3 Länder");
    expect(labels.selectedCount?.(MANY)).toBe("3 ausgewählt");
    expect(labels.rootAnnouncement?.(ONE)).toBe("Alle Regionen, 1 Region");
    expect(labels.rootAnnouncement?.(MANY)).toBe("Alle Regionen, 3 Regionen");
    expect(labels.levelAnnouncement?.("Europa", DEPTH, ONE)).toBe("Europa, Ebene 2, 1 Land");
    expect(labels.levelAnnouncement?.("Europa", DEPTH, MANY)).toBe("Europa, Ebene 2, 3 Länder");
    expect(labels.resultsAnnouncement?.(ONE)).toBe("1 Ergebnis");
    expect(labels.resultsAnnouncement?.(MANY)).toBe("3 Ergebnisse");
  });

  it("has a keyboard hint for each mode", () => {
    expect(labels.keyboardHint?.("tree", "ltr")).toMatch(/aufklappen/u);
    expect(labels.keyboardHint?.("columns", "ltr")).toMatch(/nächste Spalte/u);
    expect(labels.keyboardHint?.("drill", "ltr")).toMatch(/eine Ebene öffnen/u);
  });
});
