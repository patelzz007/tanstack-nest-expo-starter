import { openableHref, parseMarkdown } from "../src/features/showcase/utils/markdown-parse";

describe("the showcase's markdown", () => {
  it("is empty for blank text", () => {
    expect(parseMarkdown("  \n ")).toEqual([]);
  });

  it("keeps escaped characters, pictures' descriptions and HTML as text", () => {
    expect(parseMarkdown("\\* ![a chart](/c.png) <b>")).toEqual([
      {
        kind: "paragraph",
        children: [
          { kind: "text", text: "*" },
          { kind: "text", text: " " },
          { kind: "text", text: "a chart" },
          { kind: "text", text: " " },
          { kind: "text", text: "<b>" },
        ],
      },
    ]);
    expect(parseMarkdown("<div>raw</div>")).toEqual([
      { kind: "paragraph", children: [{ kind: "text", text: "<div>raw</div>" }] },
    ]);
  });

  it("reads a fence with and without a language, and lists with and without a start", () => {
    expect(parseMarkdown("```\nplain\n```")).toEqual([{ kind: "code", text: "plain", language: null }]);
    expect(parseMarkdown("- one")).toEqual([
      { kind: "list", ordered: false, start: 1, items: [[{ kind: "paragraph", children: [{ kind: "text", text: "one" }] }]] },
    ]);
    expect(parseMarkdown("3. three")).toMatchObject([{ kind: "list", ordered: true, start: 3 }]);
  });

  it("reads a link reference definition as its raw text", () => {
    expect(parseMarkdown("[a]: https://example.com")).toEqual([
      { kind: "paragraph", children: [{ kind: "text", text: "[a]: https://example.com" }] },
    ]);
  });

  it("opens only web addresses", () => {
    expect(openableHref("https://example.com/a")).toBe("https://example.com/a");
    expect(openableHref("javascript:alert(1)")).toBeNull();
    expect(openableHref("/showcase/button")).toBeNull();
  });
});

describe("tokens the lexer leaves without children", () => {
  it("reads a quote, a list item and a table cell that hold nothing", () => {
    expect(parseMarkdown(">")).toEqual([{ kind: "quote", blocks: [] }]);
    expect(parseMarkdown("-")).toMatchObject([{ kind: "list", items: [[]] }]);
    expect(parseMarkdown("|a|\n|-|\n| |")).toMatchObject([{ kind: "table", rows: [[[{ kind: "text", text: "" }]]] }]);
  });
});
