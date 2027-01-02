import { delimiterOf, pastedLines } from "./pasted-lines.js";

describe("pasted lines", () => {
  it("reads lines of cells, with LF or CRLF, and leaves blank lines out", () => {
    expect(pastedLines("name,email\r\nAda,ada@example.com\n\n , \nBo,bo@example.com\n")).toEqual([
      ["name", "email"],
      ["Ada", "ada@example.com"],
      ["Bo", "bo@example.com"],
    ]);
    expect(pastedLines("")).toEqual([]);
  });

  it("takes the quotes off a quoted cell, which may hold the delimiter, a line break or a doubled quote", () => {
    expect(pastedLines('name,note\n"Lee, Ann","said ""hi""\nthen left"\n""""')).toEqual([
      ["name", "note"],
      ["Lee, Ann", 'said "hi"\nthen left'],
      ['"'],
    ]);
    // A quote in the middle of a cell is part of it, and text after a closing quote joins the cell.
    expect(pastedLines('a"b,"c"d')).toEqual([['a"b', "cd"]]);
  });

  it("uses the delimiter the first line uses most outside quotes, a comma by default", () => {
    expect(delimiterOf("a;b;c\nd,e")).toBe(";");
    expect(delimiterOf('"x,y,z"\tb')).toBe("\t");
    expect(delimiterOf("single")).toBe(",");
    expect(delimiterOf("a,b;c")).toBe(",");
    expect(pastedLines("name\tplan\nAda\tteam")).toEqual([
      ["name", "plan"],
      ["Ada", "team"],
    ]);
  });
});
