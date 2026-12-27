import {
  CodeBlock,
  CodeBlockCopyButton,
  CodeBlockDownloadButton,
  CodeBlockExpandButton,
  CodeBlockHeader,
  CodeBlockLanguage,
  CodeBlockTitle,
  CodeBlockWrapToggle,
} from "@repo/ui/components/code-block/code-block";
import {
  ansiToLines,
  buildWordDecorations,
  highlightCode,
  markdownCodeProps,
  markdownFences,
  normalizeCode,
  parseLineSpec,
  parseUnifiedDiff,
  resolveCodeBlockLanguage,
  stripNotationComments,
  toPlainLines,
} from "@repo/ui/components/code-block/code-block-highlight";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const CODE = "function add(a, b) {\n  return a + b;\n}";

const rows = () => Array.from(document.querySelectorAll('[data-slot="code-block-line-content"]'), (row) => row.textContent);

describe("code block helpers", () => {
  it("parses line specs and ignores nonsense", () => {
    expect([...parseLineSpec("2-4, 7, x, 9-8, 0")]).toEqual([2, 3, 4, 7]);
    expect([...parseLineSpec([1, -1, 2.5, 3])]).toEqual([1, 3]);
    expect(parseLineSpec(undefined).size).toBe(0);
  });

  it("normalizes line endings and numbers plain lines", () => {
    expect(normalizeCode("a\r\nb\rc")).toBe("a\nb\nc");
    expect(toPlainLines("a\nb", 5).map((line) => [line.number, line.text])).toEqual([
      [5, "a"],
      [6, "b"],
    ]);
  });

  it("strips notation comments only", () => {
    expect(stripNotationComments("a(); // [!code highlight]\nb(); // keep")).toBe("a();\nb(); // keep");
  });

  it("decorates each occurrence of a word without overlaps", () => {
    const decorations = buildWordDecorations("foo foobar", ["foo", "foobar"]);

    expect(decorations.map(({ start, end }) => [start, end])).toEqual([
      [0, 3],
      [4, 7],
    ]);
  });

  it("splits markdown into prose and fences, flagging an unterminated one", () => {
    const parts = markdownFences("Hi\n```ts\nconst a = 1\n```\nbye\n```js\nx(");

    expect(parts.map((part) => part.type)).toEqual(["text", "code", "text", "code"]);
    expect(parts.at(1)).toMatchObject({ language: "ts", content: "const a = 1", open: false });
    expect(parts.at(3)).toMatchObject({ language: "js", content: "x(", open: true });
  });

  it("reads code and language from markdown element props", () => {
    expect(markdownCodeProps({ className: "language-tsx", children: ["<a />", "\n"] })).toEqual({
      code: "<a />",
      language: "tsx",
    });
  });

  it("turns ANSI escapes into styled tokens", () => {
    const [line] = ansiToLines("\u001b[1;31mfail\u001b[0m ok");

    expect(line?.text).toBe("fail ok");
    expect(line?.tokens.at(0)).toMatchObject({ content: "fail", fontStyle: "bold" });
    expect(line?.tokens.at(0)?.color).toBeDefined();
    expect(line?.tokens.at(1)?.color).toBeUndefined();
  });

  it("parses a unified diff, including removed lines that look like headers", () => {
    const [file] = parseUnifiedDiff(
      "diff --git a/q.sql b/q.sql\n--- a/q.sql\n+++ b/q.sql\n@@ -1,2 +1,2 @@\n--- old comment\n+-- new comment\n select 1;",
    );

    expect(file).toMatchObject({ file: "q.sql", added: 1, removed: 1 });
    expect(file?.lines.map((line) => line.text)).toEqual(["@@ -1,2 +1,2 @@", "-- old comment", "-- new comment", "select 1;"]);
  });

  it("highlights known languages and leaves unknown ones plain", async () => {
    expect(resolveCodeBlockLanguage("TS")).toBeDefined();
    expect(resolveCodeBlockLanguage("klingon")).toBeUndefined();

    const coloured = await highlightCode("const a = 1", { language: "typescript" });
    const plain = await highlightCode("const a = 1", { language: "klingon" });

    expect(coloured.at(0)?.tokens.length).toBeGreaterThan(1);
    expect(coloured.at(0)?.tokens.some((token) => token.color)).toBe(true);
    expect(plain.at(0)?.tokens).toHaveLength(1);
  });
});

describe("CodeBlock", () => {
  it("renders the source lines in a named region with header chrome", () => {
    render(
      <CodeBlock code={CODE} language="javascript" highlight={false}>
        <CodeBlockHeader>
          <CodeBlockTitle>add.js</CodeBlockTitle>
          <CodeBlockLanguage />
        </CodeBlockHeader>
      </CodeBlock>,
    );

    expect(rows()).toEqual(["function add(a, b) {", "  return a + b;", "}"]);
    expect(screen.getByRole("region", { name: "javascript code" })).toBeInTheDocument();
    expect(screen.getByText("add.js")).toBeInTheDocument();
    expect(screen.getByText("javascript")).toHaveAttribute("data-slot", "code-block-language");
  });

  it("applies highlighting asynchronously without changing the text", async () => {
    render(<CodeBlock code={CODE} language="javascript" />);

    await waitFor(() =>
      expect(document.querySelectorAll('[data-slot="code-block-line-content"] span').length).toBeGreaterThan(3),
    );
    expect(rows()).toEqual(["function add(a, b) {", "  return a + b;", "}"]);
  });

  it("copies the source without notation comments", async () => {
    const user = userEvent.setup();
    const onCopy = vi.fn();
    render(
      <CodeBlock code={"run(); // [!code ++]"} highlight={false}>
        <CodeBlockCopyButton onCopy={onCopy} />
      </CodeBlock>,
    );

    await user.click(screen.getByRole("button", { name: "Copy code" }));

    expect(await navigator.clipboard.readText()).toBe("run();");
    expect(onCopy).toHaveBeenCalledWith("run();");
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
  });

  it("downloads under a language extension", async () => {
    const createObjectURL = vi.fn(() => "blob:code");
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const onDownload = vi.fn();
    render(
      <CodeBlock code={CODE} language="javascript" highlight={false}>
        <CodeBlockDownloadButton onDownload={onDownload} />
      </CodeBlock>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Download code" }));

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);
    expect(onDownload).toHaveBeenCalledWith("code.js");
    click.mockRestore();
  });

  it("toggles wrapping and collapses past maxLines", async () => {
    const onWrapChange = vi.fn();
    render(
      <CodeBlock code={CODE} highlight={false} maxLines={2} onWrapChange={onWrapChange}>
        <CodeBlockWrapToggle />
        <CodeBlockExpandButton />
      </CodeBlock>,
    );

    const wrap = document.querySelector<HTMLElement>('[data-slot="code-block-wrap-toggle"]');
    await userEvent.click(wrap ?? document.body);
    expect(onWrapChange).toHaveBeenCalledWith(true);
    expect(wrap).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(screen.getByRole("button", { name: "Show less" })).toHaveAttribute("aria-expanded", "true");
  });

  it("selects lines, extending with shift", async () => {
    const user = userEvent.setup();
    const onSelectedLinesChange = vi.fn();
    render(<CodeBlock code={CODE} highlight={false} selectable onSelectedLinesChange={onSelectedLinesChange} />);
    const options = screen.getAllByRole("option");

    await user.click(options.at(0) ?? document.body);
    expect(onSelectedLinesChange).toHaveBeenLastCalledWith([1]);
    await user.keyboard("{Shift>}");
    await user.click(options.at(2) ?? document.body);
    await user.keyboard("{/Shift}");

    expect(onSelectedLinesChange).toHaveBeenLastCalledWith([1, 2, 3]);
    expect(options.at(1)).toHaveAttribute("aria-selected", "true");
  });

  it("folds and unfolds an indented region", async () => {
    render(<CodeBlock code={CODE} highlight={false} foldable />);

    await userEvent.click(screen.getByRole("button", { name: /^Fold lines 1 to/ }));
    expect(rows()).not.toContain("  return a + b;");

    await userEvent.click(screen.getByRole("button", { name: /^Unfold lines 1 to/ }));
    expect(rows()).toContain("  return a + b;");
  });

  it("throws when a part is used outside the block", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => render(<CodeBlockWrapToggle />)).toThrow(/CodeBlockWrapToggle/);
    vi.restoreAllMocks();
  });
});

describe("CodeBlock theme, font and labels", () => {
  const block = (): HTMLElement => {
    const root = document.querySelector<HTMLElement>('[data-slot="code-block"]');
    if (root === null) throw new Error("no code block");
    return root;
  };

  it("is a dark surface in the light app theme, with the code font", () => {
    render(<CodeBlock code="a" highlight={false} />);

    expect(block()).toHaveClass("dark", "[--code-block-font:var(--font-code,var(--font-mono))]");
    expect(block()).toHaveAttribute("data-surface", "dark");
    expect(document.querySelector("pre")).toHaveClass("font-(family-name:--code-block-font)");
  });

  it("follows the app theme when the theme pair has a light side", () => {
    render(<CodeBlock code="a" highlight={false} themes={{ light: "github-light", dark: "github-dark" }} />);

    expect(block()).not.toHaveClass("dark");
    expect(block()).not.toHaveAttribute("data-surface");
  });

  it("takes replacement strings from the root", () => {
    render(
      <CodeBlock
        code={"a\n\nb"}
        language="json"
        highlight={false}
        selectable
        labels={{
          copy: "Copier",
          blankLine: "Vide",
          languageCode: (language) => `code ${language}`,
          lines: (label) => `lignes ${label}`,
        }}
      >
        <CodeBlockCopyButton />
      </CodeBlock>,
    );

    expect(screen.getByRole("button", { name: "Copier" })).toBeInTheDocument();
    expect(screen.getByRole("listbox", { name: "lignes code json" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Vide" })).toBeInTheDocument();
  });
});
