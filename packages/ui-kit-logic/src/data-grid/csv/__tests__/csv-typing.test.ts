import { describe, expect, it } from "vite-plus/test";

import { csvDynamicTyping, inferCsvCell } from "../csv-typing";

describe("inferring a cell", () => {
  it("reads an empty field as null", () => {
    expect(inferCsvCell("")).toBeNull();
  });

  it.each([
    ["true", true],
    ["TRUE", true],
    ["False", false],
  ])("reads %j as a boolean", (field, value) => {
    expect(inferCsvCell(field)).toBe(value);
  });

  it.each([
    ["42", 42],
    ["-5", -5],
    ["+3", 3],
    ["-1.5e3", -1500],
    [".5", 0.5],
    ["5.", 5],
    ["0", 0],
    ["0.25", 0.25],
    ["1E-2", 0.01],
  ])("reads %j as a number", (field, value) => {
    expect(inferCsvCell(field)).toBe(value);
  });

  it.each([
    "007",
    "-01.5",
    "12345678901234567890",
    "1e400",
    "1,5",
    "1 000",
    "0x10",
    "Infinity",
    "NaN",
    " 5",
    "5 ",
    "1.2.3",
    "e5",
    "yes",
  ])("keeps %j as text", (field) => {
    expect(inferCsvCell(field)).toBe(field);
  });

  it("reads a decimal comma when asked", () => {
    expect(inferCsvCell("1,5", ",")).toBe(1.5);
    expect(inferCsvCell("-,25", ",")).toBe(-0.25);
    expect(inferCsvCell("1.5", ",")).toBe("1.5");
  });
});

describe("dynamic typing as a transform", () => {
  it("types every column by default", () => {
    const transform = csvDynamicTyping();
    expect(transform("12", { index: 3, name: undefined })).toBe(12);
  });

  it("types only the configured columns, by index or header name", () => {
    const transform = csvDynamicTyping({ decimalSeparator: ",", columns: ["price", 0] });
    expect(transform("1,5", { index: 2, name: "price" })).toBe(1.5);
    expect(transform("7", { index: 0, name: undefined })).toBe(7);
    expect(transform("7", { index: 1, name: "code" })).toBe("7");
    expect(transform("7", { index: 1, name: undefined })).toBe("7");
  });
});
