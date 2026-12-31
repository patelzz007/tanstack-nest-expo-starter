import {
  ansiToLines,
  buildWordDecorations,
  codeBlockLanguages,
  codeBlockThemes,
  isDarkCodeSurface,
  oneDarkProAccessibleForeground,
  preloadCodeBlockHighlighter,
  DEFAULT_CODE_BLOCK_THEMES,
  ONE_DARK_PRO_BACKGROUND,
  ONE_DARK_PRO_AA_FOREGROUNDS,
  highlightCode,
  markdownCodeProps,
  markdownFences,
  parseLineSpec,
  parseUnifiedDiff,
  resetCodeBlockHighlighter,
  resolveCodeBlockLanguage,
  toPlainLines,
  type CodeBlockHighlightOptions,
  type CodeBlockLine,
  type CodeBlockTransformer,
} from "@repo/ui/components/code-block/code-block-highlight";
import { createElement } from "react";
import { createPortal } from "react-dom";

type LineHook = NonNullable<CodeBlockTransformer["line"]>;
type LineElement = Parameters<LineHook>[0];
type LineChild = LineElement["children"];

const text = (value: string): { type: "text"; value: string } => ({ type: "text", value });

const span = (properties: LineElement["properties"], children: LineChild = [text("x")]): LineElement => ({
  type: "element",
  tagName: "span",
  properties,
  children,
});

/** Highlights one JSON line after a transformer has rewritten its hast. */
const transformed = async (
  rewrite: (line: LineElement) => void,
  options: CodeBlockHighlightOptions = {},
): Promise<CodeBlockLine | undefined> => {
  const lines = await highlightCode("1", {
    language: "json",
    transformers: [{ line: (node) => rewrite(node) }],
    ...options,
  });
  return lines.at(0);
};

beforeEach(() => resetCodeBlockHighlighter());
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("highlighter loading", () => {
  afterEach(() => {
    vi.doUnmock("shiki/engine/javascript");
  });

  it("tries again after a load that failed", async () => {
    const actual = await vi.importActual<typeof import("shiki/engine/javascript")>("shiki/engine/javascript");
    const createJavaScriptRegexEngine = vi.fn(actual.createJavaScriptRegexEngine).mockImplementationOnce(() => {
      throw new Error("offline");
    });
    vi.doMock("shiki/engine/javascript", () => ({ ...actual, createJavaScriptRegexEngine }));

    const failed = await highlightCode('{"a": 1}', { language: "json" });
    const retried = await highlightCode('{"a": 1}', { language: "json" });

    expect(failed).toEqual(toPlainLines('{"a": 1}', 1));
    expect(createJavaScriptRegexEngine).toHaveBeenCalledTimes(2);
    expect(retried.at(0)?.tokens.length).toBeGreaterThan(1);
  });
});

describe("languages", () => {
  it("resolves aliases and only the map own keys", () => {
    expect(resolveCodeBlockLanguage(" YML ")).toBe("yaml");
    expect(resolveCodeBlockLanguage()).toBeUndefined();
    expect(resolveCodeBlockLanguage("constructor")).toBeUndefined();
    expect(resolveCodeBlockLanguage("toString")).toBeUndefined();
  });

  it("loads every registered grammar and theme", async () => {
    const loaded = await Promise.all(
      [...Object.values(codeBlockLanguages), ...Object.values(codeBlockThemes)].map((load) => load()),
    );

    expect(loaded.every(Boolean)).toBe(true);
  });
});

describe("line specs and word decorations", () => {
  it("skips empty parts and ranges starting at zero", () => {
    expect([...parseLineSpec(" ,0-3,,5")]).toEqual([5]);
  });

  it("limits a word to the requested source lines", () => {
    const code = "ab\nab\n\nab ab";

    const onSecondAndFourth = buildWordDecorations(code, [{ word: "ab", lines: [2, 4] }]);
    const everywhere = buildWordDecorations(code, [{ word: "ab" }]);

    expect(onSecondAndFourth.map((range) => range.start)).toEqual([3, 7, 10]);
    expect(everywhere).toHaveLength(4);
  });

  it("returns nothing without words or for an empty word", () => {
    expect(buildWordDecorations("ab")).toEqual([]);
    expect(buildWordDecorations("ab", [])).toEqual([]);
    expect(buildWordDecorations("ab", [""])).toEqual([]);
  });
});

describe("markdown helpers", () => {
  it("walks nested nodes and keeps the first language", () => {
    const children = [
      createElement(
        "code",
        { key: "a", className: "x language-c++" },
        "a",
        1,
        null,
        false,
        createElement("em", { className: "language-js" }, "b"),
      ),
      createElement("br", { key: "b", className: "plain" }),
    ];

    expect(markdownCodeProps({ children })).toEqual({ code: "a1b", language: "c++" });
  });

  it("passes over portals and class names without a language", () => {
    const children = [createPortal("elsewhere", document.body), "kept"];

    expect(markdownCodeProps({ className: "plain", children })).toEqual({
      code: "kept",
      language: undefined,
    });
  });

  it("is empty without children or a language", () => {
    expect(markdownCodeProps({})).toEqual({ code: "", language: undefined });
  });

  it("closes a fence only with the same character, long enough and bare", () => {
    const markdown = ["~~~~", "```", "~~~", "~~~~ js", "~~~~~", "````", "a", "````"].join("\n");

    expect(markdownFences(markdown)).toEqual([
      { type: "code", content: "```\n~~~\n~~~~ js", language: undefined, open: false },
      { type: "code", content: "a", language: undefined, open: false },
    ]);
  });
});

describe("highlightCode", () => {
  it("numbers from startLine and applies every presentation prop", async () => {
    const lines = await highlightCode("1\n2\n3\n4\n5\n6\n7", {
      language: "json",
      startLine: 10,
      highlightedLines: [1],
      focusedLines: "2",
      diff: { added: [3], removed: [3, 4] },
      lineLevels: { error: [5], warning: [6], info: [7] },
    });

    expect(lines.map((line) => line.number)).toEqual([10, 11, 12, 13, 14, 15, 16]);
    expect(lines.map((line) => line.state)).toEqual([
      { highlighted: true },
      { focused: true },
      { diff: "add" },
      { diff: "remove" },
      { level: "error" },
      { level: "warning" },
      { level: "info" },
    ]);
  });

  it.each([
    ["highlighted focused", { highlighted: true, focused: true }],
    ["diff add", { diff: "add" }],
    ["diff remove", { diff: "remove" }],
    ["diff", undefined],
    ["error", { level: "error" }],
    ["warning", { level: "warning" }],
    ["info", { level: "info" }],
  ])('reads the line state from the classes "%s"', async (classes, state) => {
    const line = await transformed((node) => {
      node.properties = { class: classes };
    });

    expect(line?.state).toEqual(state);
  });

  it("reads classes given as a list under className", async () => {
    const line = await transformed((node) => {
      node.properties = { className: ["highlighted"] };
    });

    expect(line?.state).toEqual({ highlighted: true });
  });

  it("turns styled spans, wrappers and bare text into tokens", async () => {
    const line = await transformed((node) => {
      node.children = [
        text("plain"),
        text(""),
        { type: "comment", value: "skipped" },
        span({ class: "cb-word" }, [text("bare"), span({ style: "color:red" })]),
        span({ style: "font-style:italic" }),
        span({ style: "font-weight:bold" }),
        span({ style: "text-decoration:underline" }),
        span({ style: "--shiki-dark:blue;;nonsense;font-size:2px" }),
        span({ style: "color:red" }, [text("")]),
        span({ style: "color:red" }, [{ type: "comment", value: "hidden" }]),
        span({ style: "color:red" }, [span({ style: "color:green" }, [])]),
        span({}, []),
        { type: "element", tagName: "br", properties: {}, children: [] },
      ];
    });

    expect(line?.tokens).toEqual([
      { content: "plain" },
      { content: "bare", word: true },
      { content: "x", color: "red", word: true },
      { content: "x", fontStyle: "italic" },
      { content: "x", fontStyle: "bold" },
      { content: "x", fontStyle: "underline" },
      { content: "x", colorDark: "blue" },
    ]);
  });

  it("marks highlighted words", async () => {
    const [line] = await highlightCode('{"a": 1}', { language: "json", highlightedWords: ["a"] });

    expect(line?.tokens.filter((token) => token.word).map((token) => token.content)).toEqual(["a"]);
  });

  it("supports the css-variables theme", async () => {
    const [line] = await highlightCode("1", {
      language: "json",
      themes: { light: "css-variables", dark: "css-variables" },
    });

    expect(line?.tokens.at(0)?.color).toContain("var(--code-");
  });

  it("falls back to the theme of the same side and warns once", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fallback = await highlightCode("1", {
      language: "json",
      themes: { light: "no-light", dark: "no-dark" },
    });
    await highlightCode("1", { language: "json", themes: { light: "no-light", dark: "no-dark" } });
    const defaults = await highlightCode("1", { language: "json" });

    expect(warn.mock.calls.map(([message]) => String(message))).toEqual([
      expect.stringContaining('"no-light" - falling back to "one-dark-pro"'),
      expect.stringContaining('"no-dark" - falling back to "one-dark-pro"'),
    ]);
    expect(fallback.at(0)?.tokens).toEqual(defaults.at(0)?.tokens);
  });

  it("stays quiet about unknown themes in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    await highlightCode("1", { language: "json", themes: { light: "quiet", dark: "quiet" } });

    expect(warn).not.toHaveBeenCalled();
  });

  it("renders plain text when a theme has been unregistered", async () => {
    const original = codeBlockThemes["one-dark-pro"];
    delete codeBlockThemes["one-dark-pro"];
    try {
      expect(await highlightCode("1", { language: "json" })).toEqual(toPlainLines("1"));
    } finally {
      if (original) codeBlockThemes["one-dark-pro"] = original;
    }
  });

  it("renders plain text when a transformer throws", async () => {
    const lines = await highlightCode("1", {
      language: "json",
      transformers: [
        {
          line: () => {
            throw new Error("boom");
          },
        },
      ],
    });

    expect(lines).toEqual(toPlainLines("1"));
  });

  it("finds the code element past other nodes", async () => {
    const lines = await highlightCode("1", {
      language: "json",
      transformers: [
        {
          root: (root) => ({
            ...root,
            children: [{ type: "comment", value: "banner" }, span({}, [text("aside")]), ...root.children],
          }),
        },
      ],
    });

    expect(lines.map((line) => line.text)).toEqual(["1"]);
  });

  it("renders plain text when the tree has no code element or no lines", async () => {
    const withoutCode = await highlightCode("1", {
      language: "json",
      transformers: [{ root: (root) => ({ ...root, children: [] }) }],
    });
    const withoutLines = await highlightCode("1", {
      language: "json",
      transformers: [
        {
          code: (node) => {
            node.children = [text("\n")];
          },
        },
      ],
    });

    expect(withoutCode).toEqual(toPlainLines("1"));
    expect(withoutLines).toEqual(toPlainLines("1"));
  });
});

describe("line reuse", () => {
  const run = (children: LineChild, classes = ""): Promise<CodeBlockLine | undefined> =>
    transformed(
      (node) => {
        node.children = children;
        node.properties = { class: classes };
      },
      { instanceKey: "reuse" },
    );

  it("keeps the same object only while nothing about the line changes", async () => {
    const variants: [LineChild, string?][] = [
      [[span({ style: "color:red" })]],
      [[span({ style: "color:red" }, [text("y")])]],
      [[span({ style: "color:red" }, [text("x")]), text("")]],
      [[span({ style: "color:blue" })]],
      [[span({ style: "color:blue;--shiki-dark:red" })]],
      [[span({ style: "color:blue;--shiki-dark:red;font-weight:bold" })]],
      [[span({ class: "cb-word", style: "color:blue;--shiki-dark:red;font-weight:bold" })]],
      [[span({ style: "color:blue" }), text("x")]],
      [[text("xx")]],
      [[text("xx")], "highlighted"],
    ];

    let previous = await run([text("start")]);
    for (const [children, classes] of variants) {
      const changed = await run(children, classes);
      expect(changed).not.toBe(previous);
      expect(await run(children, classes)).toBe(changed);
      previous = changed;
    }
  });

  it("reuses earlier lines of a growing document and builds the new ones", async () => {
    const first = await highlightCode("1", { language: "json" });
    const grown = await highlightCode("1\n2", { language: "json" });

    expect(grown.at(0)).toBe(first.at(0));
    expect(grown).toHaveLength(2);
  });

  it("forgets the oldest document past the cache bound", async () => {
    const first = await highlightCode("1", { language: "json", instanceKey: "0" });
    for (let index = 1; index <= 24; index += 1) {
      await highlightCode("1", { language: "json", instanceKey: String(index) });
    }
    const second = await highlightCode("1", { language: "json", instanceKey: "2" });
    const again = await highlightCode("1", { language: "json", instanceKey: "0" });

    expect(again.at(0)).not.toBe(first.at(0));
    expect(await highlightCode("1", { language: "json", instanceKey: "2" })).not.toBe(second);
  });
});

describe("ansiToLines", () => {
  const styles = (input: string): CodeBlockLine["tokens"] => ansiToLines(input).at(0)?.tokens ?? [];
  const esc = (params: string): string => `\u001b[${params}m`;

  it("maps the normal and bright foregrounds onto themed variables", () => {
    const [red, brightCyan] = styles(`${esc("31")}a${esc("96")}b`);

    expect(red?.color).toBe("var(--code-ansi-red, var(--tone-red))");
    expect(red?.colorDark).toBe("var(--code-ansi-red, var(--tone-red))");
    expect(brightCyan?.color).toBe("var(--code-ansi-bright-cyan, var(--tone-teal))");
  });

  it("toggles bold, italic and underline", () => {
    const tokens = styles(`${esc("1")}a${esc("22;3")}b${esc("23;4")}c${esc("24")}d`);

    expect(tokens.map((token) => token.fontStyle)).toEqual(["bold", "italic", "underline", undefined]);
  });

  it.each([
    ["38;5;1", "var(--code-ansi-red, var(--tone-red))"],
    ["38;5;16", "#000000"],
    ["38;5;110", "#87afd7"],
    ["38;5;231", "#ffffff"],
    ["38;5;232", "#080808"],
    ["38;5", "var(--code-ansi-black, var(--muted-foreground))"],
    ["38;2;1;2;255", "#0102ff"],
    ["38;2", "#000000"],
  ])("reads the extended colour %s", (params, hex) => {
    const [token] = styles(`${esc(params)}a`);

    expect(token).toMatchObject({ color: hex, colorDark: hex });
  });

  it("skips background colours and clears the foreground on 39 and 0", () => {
    const tokens = styles(`${esc("48;5;31")}a${esc("48;2;31;32;33")}b${esc("31")}c${esc("39")}d${esc("31;48")}e${esc("")}f`);

    expect(tokens.map((token) => Boolean(token.color))).toEqual([false, false, true, false, true, false]);
  });

  it("ignores an unfinished 38 and strips non-colour escapes", () => {
    const [line] = ansiToLines("\u001b[2K\u001b]0;title\u0007\u001b(Ba\u001b[38;9mb", 3);

    expect(line).toMatchObject({ number: 3, text: "ab" });
    expect(line?.tokens.every((token) => token.color === undefined)).toBe(true);
  });
});

describe("parseUnifiedDiff", () => {
  it("names a new file by its new path and a plain deletion by its old one", () => {
    const files = parseUnifiedDiff(
      [
        "--- /dev/null",
        "+++ b/new.txt",
        "@@ -0,0 +1 @@",
        "+hello",
        "--- a/gone.txt",
        "+++ /dev/null",
        "@@ -1 +0,0 @@",
        "-bye",
      ].join("\n"),
    );

    expect(files.map(({ file, added, removed }) => [file, added, removed])).toEqual([
      ["new.txt", 1, 0],
      ["gone.txt", 0, 1],
    ]);
  });

  it("keeps one entry for a git deletion", () => {
    const files = parseUnifiedDiff(
      "diff --git a/x b/x\ndeleted file mode 100644\nindex 1..0\n--- a/x\n+++ /dev/null\n@@ -1 +0,0 @@\n-a",
    );

    expect(files.map((file) => [file.file, file.removed])).toEqual([["x", 1]]);
  });

  it("ignores rows and hunks that belong to no file", () => {
    expect(parseUnifiedDiff("+++ /dev/null\n@@ -1 +1 @@\n+a\n b\nprose")).toEqual([]);
  });

  it("keeps blank context, extra rows and the hunk context label", () => {
    const [file] = parseUnifiedDiff("+++ b/f\n@@ -9,2 +99,2 @@ function f()\n a\n\n+extra\n\nnot a row");

    expect(file?.lines.map((line) => line.text)).toEqual(["@@ -9,2 +99,2 @@ function f()", "a", "", "extra"]);
    expect(file?.lines.at(0)?.tokens.map((token) => token.content)).toEqual(["@@ -9,2 +99,2 @@", " function f()"]);
    expect(file?.lines.at(1)?.gutter).toBe("  9  99");
    expect(file?.hunks).toEqual([{ header: "@@ -9,2 +99,2 @@ function f()", at: 1 }]);
  });
});

describe("One Dark Pro", () => {
  const channel = (hex: string, at: number): number => {
    const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance = (hex: string): number => 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);

  it("is the default in both app themes, as a dark surface", () => {
    expect(DEFAULT_CODE_BLOCK_THEMES).toEqual({ light: "one-dark-pro", dark: "one-dark-pro" });
    expect(isDarkCodeSurface(DEFAULT_CODE_BLOCK_THEMES)).toBe(true);
    expect(isDarkCodeSurface({ light: "github-light", dark: "github-dark" })).toBe(false);
  });

  it("lifts every low-contrast colour to AA on its own background", () => {
    for (const replacement of ONE_DARK_PRO_AA_FOREGROUNDS.values()) {
      const ratio = (luminance(replacement) + 0.05) / (luminance(ONE_DARK_PRO_BACKGROUND) + 0.05);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    }
    expect(oneDarkProAccessibleForeground("#E06C75")).toBe("#e1717a");
    expect(oneDarkProAccessibleForeground("#abb2bf")).toBe("#abb2bf");
  });
});

describe("preloadCodeBlockHighlighter", () => {
  it("loads every registered grammar by default", async () => {
    await expect(preloadCodeBlockHighlighter()).resolves.toBeUndefined();
  });

  it("loads the requested grammars and skips unknown ones", async () => {
    await preloadCodeBlockHighlighter({ languages: ["js", "nope"], themes: { light: "github-light", dark: "github-dark" } });

    const lines = await highlightCode("const a = 1;", { language: "js" });

    expect(lines.at(0)?.tokens.length).toBeGreaterThan(1);
  });
});
