import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { exportFileName, guardFormulaText, isFormulaLikeText, isUnsafeFormula, withoutXmlUnsafeCharacters } from "../text-safety";

describe("guardFormulaText", () => {
  it.each(["=SUM(A1)", "+1", "-1+2", "@cmd", "\tx", "\rx", "＝1", "＋1", "－1", "＠x"])(
    "prefixes %j with an apostrophe",
    (text: string) => {
      expect(isFormulaLikeText(text)).toBe(true);
      expect(guardFormulaText(text)).toBe(`'${text}`);
    },
  );

  it.each(["plain", "", " =not at start", "1-2", "'=already"])("leaves %j alone", (text: string) => {
    expect(guardFormulaText(text)).toBe(text);
  });

  it("never leaves a guarded text starting like a formula (property)", () => {
    fc.assert(
      fc.property(fc.string(), (text: string) => {
        expect(isFormulaLikeText(guardFormulaText(text))).toBe(false);
      }),
    );
  });
});

describe("withoutXmlUnsafeCharacters", () => {
  it("removes C0 controls, lone surrogates and U+FFFE/FFFF, and keeps tabs, line breaks and astral characters", () => {
    expect(withoutXmlUnsafeCharacters("a\u0000b\u0008c\u000Bd\u001Fe")).toBe("abcde");
    expect(withoutXmlUnsafeCharacters("x\uD800y\uDC00z\uFFFE\uFFFF")).toBe("xyz");
    expect(withoutXmlUnsafeCharacters("tab\tline\nret\r😀 中文")).toBe("tab\tline\nret\r😀 中文");
  });
});

describe("isUnsafeFormula", () => {
  it.each(['WEBSERVICE("http://x")', 'hyperlink("x","y")', "cmd|' /C calc'!A0", "IMPORTXML(A1, B1)", "IMAGE (A1)"])(
    "flags %j",
    (formula: string) => {
      expect(isUnsafeFormula(formula)).toBe(true);
    },
  );

  it.each(["SUM(A1:A3)", "A1*2", 'IF(A1>0,"yes","no")', "MYHYPERLINKS(A1)"])("allows %j", (formula: string) => {
    expect(isUnsafeFormula(formula)).toBe(false);
  });
});

describe("exportFileName", () => {
  it("drops folders, unsafe and control characters, and ends in the extension once", () => {
    expect(exportFileName("reports/Q3: sales", "xlsx")).toBe("reports Q3 sales.xlsx");
    expect(exportFileName("Sales.XLSX", "xlsx")).toBe("Sales.xlsx");
    expect(exportFileName("a\u0007b", "csv")).toBe("ab.csv");
    expect(exportFileName("../../etc/passwd", "json")).toBe("etc passwd.json");
  });

  it("falls back to export, and caps the stem", () => {
    expect(exportFileName("", "pdf")).toBe("export.pdf");
    expect(exportFileName("...", "pdf")).toBe("export.pdf");
    expect(exportFileName("x".repeat(500), "pdf")).toBe(`${"x".repeat(120)}.pdf`);
  });
});
