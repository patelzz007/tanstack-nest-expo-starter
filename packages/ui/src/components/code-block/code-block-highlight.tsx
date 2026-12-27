import type { DataValue } from "@repo/ui/lib/types";
import { Children, isValidElement } from "react";
import type { ReactNode } from "react";
import type { ShikiTransformer } from "shiki";
import type { HighlighterCore, LanguageInput, ThemeInput } from "shiki/core";
import { z } from "zod";

// `process` for the type checker only: a Vite app has no Node types, and
// every bundler (Vite in dev and build, Next, webpack) replaces
// process.env.NODE_ENV before a browser runs it.
declare const process: { env: { NODE_ENV?: string } };

/**
 * One themed slice of a line. `color`/`colorDark` emit as `--cb-c`/`--cb-cd`
 * custom properties, so one rule pair on the `<pre>` theme-switches the whole
 * block. An uncoloured token keeps both undefined and renders as a bare text
 * node with no wrapper.
 */
export type CodeBlockToken = {
  content: string;
  color?: string;
  colorDark?: string;
  fontStyle?: CodeBlockFontStyle;
  word?: boolean;
};

export type CodeBlockFontStyle = "italic" | "bold" | "underline";

export type CodeBlockDiffKind = "add" | "remove";

export type CodeBlockLevel = "error" | "warning" | "info";

/**
 * Per-line presentation state, resolved once at highlight time.
 *
 * Two sources merge here: the props on the root, and the classes a shiki
 * transformer put on the line, so `@shikijs/transformers` notation such as
 * `[!code ++]` reaches the same place without the renderer knowing shiki
 * exists. Props win on conflict, because notation lives in the source string,
 * which a consumer often does not control.
 */
export type CodeBlockLineState = {
  highlighted?: boolean;
  diff?: CodeBlockDiffKind;
  focused?: boolean;
  level?: CodeBlockLevel;
};

/**
 * A rendered line. `number` is the DISPLAYED number (offset by `startLine`);
 * line specs address source lines, so changing `startLine` never invalidates
 * them. Instances are reused across passes when unchanged, which is what lets
 * the row be a plain `React.memo` and a streamed chunk cost one re-render.
 */
export type CodeBlockLine = {
  tokens: CodeBlockToken[];
  number: number;
  text: string;
  state?: CodeBlockLineState;
  /**
   * Replaces the counter-driven gutter number for this row - a unified patch
   * shows "old new" pairs, a hunk header shows dots. Rendered verbatim.
   */
  gutter?: string;
};

/** Source lines, as `[2, 3, 4]` or as a range string such as `"2-4,7"`. */
export type CodeBlockLineSpec = number[] | string;

export type CodeBlockDiffSpec = {
  added?: CodeBlockLineSpec;
  removed?: CodeBlockLineSpec;
};

export type CodeBlockLevelSpec = Partial<Record<CodeBlockLevel, CodeBlockLineSpec>>;

/** A word to mark, optionally restricted to some source lines. */
export type CodeBlockWordSpec = string | { word: string; lines?: CodeBlockLineSpec };

export type CodeBlockThemes = { light: string; dark: string };

/**
 * shiki's own transformer type, imported type-only so it erases at compile
 * time and costs the bundle nothing. The previous structural stand-in
 * (`Record<string, unknown>`) rejected every real `ShikiTransformer`: an
 * interface without an index signature is not assignable to it.
 */
export type CodeBlockTransformer = ShikiTransformer;

export type CodeBlockHighlightOptions = {
  language?: string;
  themes?: CodeBlockThemes;
  transformers?: CodeBlockTransformer[];
  startLine?: number;
  /**
   * Distinguishes same-signature blocks in the line-reuse cache. Without it,
   * two identically-configured streams evict each other's previous document.
   * The root passes its own instance id.
   */
  instanceKey?: string;
  highlightedLines?: CodeBlockLineSpec;
  highlightedWords?: CodeBlockWordSpec[];
  focusedLines?: CodeBlockLineSpec;
  diff?: CodeBlockDiffSpec;
  lineLevels?: CodeBlockLevelSpec;
};

/** What a `CodeBlockLineActions` render prop receives. */
export type CodeBlockLineActionContext = {
  line: number;
  text: string;
  state?: CodeBlockLineState;
};

export type CodeBlockLineActionsRender = (context: CodeBlockLineActionContext) => ReactNode;

/* -------------------------------------------------------------------------- */
/*                                  Languages                                  */
/* -------------------------------------------------------------------------- */

/**
 * A STATIC map, never ``import(`shiki/langs/${lang}.mjs`)``: a template import
 * makes bundlers bundle all ~200 grammars. Written out, each entry is its own
 * lazy chunk. To add a language, add a line: that is the intended extension
 * point of this file.
 */
export const codeBlockLanguages: Record<string, () => Promise<LanguageInput>> = {
  bash: () => import("shiki/langs/bash.mjs"),
  c: () => import("shiki/langs/c.mjs"),
  cpp: () => import("shiki/langs/cpp.mjs"),
  csharp: () => import("shiki/langs/csharp.mjs"),
  css: () => import("shiki/langs/css.mjs"),
  diff: () => import("shiki/langs/diff.mjs"),
  docker: () => import("shiki/langs/docker.mjs"),
  go: () => import("shiki/langs/go.mjs"),
  graphql: () => import("shiki/langs/graphql.mjs"),
  html: () => import("shiki/langs/html.mjs"),
  java: () => import("shiki/langs/java.mjs"),
  javascript: () => import("shiki/langs/javascript.mjs"),
  json: () => import("shiki/langs/json.mjs"),
  jsx: () => import("shiki/langs/jsx.mjs"),
  kotlin: () => import("shiki/langs/kotlin.mjs"),
  markdown: () => import("shiki/langs/markdown.mjs"),
  php: () => import("shiki/langs/php.mjs"),
  python: () => import("shiki/langs/python.mjs"),
  ruby: () => import("shiki/langs/ruby.mjs"),
  rust: () => import("shiki/langs/rust.mjs"),
  scss: () => import("shiki/langs/scss.mjs"),
  shell: () => import("shiki/langs/shellscript.mjs"),
  sql: () => import("shiki/langs/sql.mjs"),
  swift: () => import("shiki/langs/swift.mjs"),
  toml: () => import("shiki/langs/toml.mjs"),
  tsx: () => import("shiki/langs/tsx.mjs"),
  typescript: () => import("shiki/langs/typescript.mjs"),
  vue: () => import("shiki/langs/vue.mjs"),
  yaml: () => import("shiki/langs/yaml.mjs"),
};

/** Spellings a consumer is likely to pass, mapped onto the map above. */
const LANGUAGE_ALIASES = new Map<string, string>(
  Object.entries({
    "c++": "cpp",
    "c#": "csharp",
    cs: "csharp",
    dockerfile: "docker",
    htm: "html",
    js: "javascript",
    jsonc: "json",
    md: "markdown",
    mdx: "markdown",
    py: "python",
    rb: "ruby",
    rs: "rust",
    sh: "shell",
    shellscript: "shell",
    ts: "typescript",
    yml: "yaml",
    zsh: "shell",
  }),
);

/** One Dark Pro's editor background: the surface a block on that theme is drawn on. */
export const ONE_DARK_PRO_BACKGROUND = "#282c34";

/**
 * One Dark Pro's token colours that read below WCAG AA (4.5:1) on its own background, each
 * lifted towards white just far enough to pass.
 */
export const ONE_DARK_PRO_AA_FOREGROUNDS = new Map<string, string>([
  ["#e06c75", "#e1717a"],
  ["#5c6370", "#8f949d"],
  ["#f44747", "#f66262"],
  ["#7f848e", "#90949d"],
  ["#be5046", "#cf7d75"],
]);

/** A token colour with its AA replacement applied (case-insensitive); other colours pass through. */
export function oneDarkProAccessibleForeground(color: string): string {
  return ONE_DARK_PRO_AA_FOREGROUNDS.get(color.toLowerCase()) ?? color;
}

async function loadOneDarkProTheme(): Promise<ThemeInput> {
  const { default: theme } = await import("shiki/themes/one-dark-pro.mjs");
  const { tokenColors = [] } = theme;
  return {
    ...theme,
    tokenColors: tokenColors.map((rule) =>
      rule.settings.foreground === undefined
        ? rule
        : { ...rule, settings: { ...rule.settings, foreground: oneDarkProAccessibleForeground(rule.settings.foreground) } },
    ),
  };
}

export const codeBlockThemes: Record<string, () => Promise<ThemeInput>> = {
  "one-dark-pro": loadOneDarkProTheme,
  "github-light": () => import("shiki/themes/github-light.mjs"),
  "github-dark": () => import("shiki/themes/github-dark.mjs"),
  /**
   * Design-token theming: every token colour becomes a `var(--code-token-*)`
   * reference, so the palette lives in the consumer's stylesheet and follows
   * their themes. Pass as BOTH sides. Variables consumed (prefix `--code-`):
   * foreground, token-constant, token-string, token-comment, token-keyword,
   * token-parameter, token-function, token-string-expression,
   * token-punctuation, token-link.
   */
  "css-variables": async () => {
    const { createCssVariablesTheme } = await import("shiki/core");
    return createCssVariablesTheme({
      name: "css-variables",
      variablePrefix: "--code-",
      fontStyle: true,
    });
  },
};

/** One Dark Pro in both app themes: the code surface stays dark in light mode too. */
export const DEFAULT_CODE_BLOCK_THEMES: CodeBlockThemes = {
  light: "one-dark-pro",
  dark: "one-dark-pro",
};

/** Themes drawn on a dark background: a block using one on its light side renders dark in every app theme. */
export const DARK_CODE_BLOCK_THEMES: ReadonlySet<string> = new Set<string>(["one-dark-pro", "github-dark"]);

/** Whether `themes` paints a dark surface even in the app's light theme. */
export function isDarkCodeSurface(themes: CodeBlockThemes): boolean {
  return DARK_CODE_BLOCK_THEMES.has(themes.light);
}

/** Resolves an alias and reports whether the grammar is actually available. */
export function resolveCodeBlockLanguage(language?: string): string | undefined {
  if (!language) return undefined;
  const normalized = language.trim().toLowerCase();
  const resolved = LANGUAGE_ALIASES.get(normalized) ?? normalized;
  /* Own keys only: "constructor" or "toString" is not a grammar. */
  return Object.hasOwn(codeBlockLanguages, resolved) ? resolved : undefined;
}

/* -------------------------------------------------------------------------- */
/*                                Pure helpers                                 */
/* -------------------------------------------------------------------------- */

function isText(value: CodeBlockLineSpec): value is string {
  return z.string().safeParse(value).success;
}

/**
 * Turns `[2, 3]` or `"2-4,7"` into a set of source line numbers.
 *
 * Deliberately total: a reversed range, a negative bound or outright garbage
 * yields an empty set rather than throwing. These values often come from user
 * content or from a model, and a code viewer that crashes on a bad range is
 * worse than one that shows no highlight.
 */
export function parseLineSpec(spec?: CodeBlockLineSpec): Set<number> {
  const out = new Set<number>();
  if (!spec) return out;

  if (!isText(spec)) {
    for (const value of spec) {
      if (Number.isInteger(value) && value > 0) out.add(value);
    }
    return out;
  }

  for (const part of spec.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;

    const range = trimmed.match(/^(\d+)\s*-\s*(\d+)$/);
    if (range) {
      const [, first, last] = range;
      const start = Number(first);
      const end = Number(last);
      if (start > 0 && end >= start) {
        for (let line = start; line <= end; line += 1) out.add(line);
      }
      continue;
    }

    if (/^\d+$/.test(trimmed)) {
      const single = Number(trimmed);
      if (single > 0) out.add(single);
    }
  }

  return out;
}

/** Normalises line endings so every downstream offset is LF-based. */
export function normalizeCode(code: string): string {
  return code.replace(/\r\n?/g, "\n");
}

/**
 * Character ranges for `highlightedWords`, as shiki `decorations`.
 *
 * shiki rejects overlapping decorations, so a later match that would overlap an
 * earlier one is dropped rather than passed through to throw.
 */
export function buildWordDecorations(
  code: string,
  words?: CodeBlockWordSpec[],
): { start: number; end: number; properties: { class: string } }[] {
  if (!words?.length) return [];

  const taken: { start: number; end: number }[] = [];
  const out: { start: number; end: number; properties: { class: string } }[] = [];

  for (const entry of words) {
    const spec = entry instanceof Object ? entry : { word: entry };
    const { word } = spec;
    if (!word) continue;
    const limit = parseLineSpec(spec.lines);

    /* Matches only move forward, so one cursor over the newlines names the
       line of each in a single pass per word. */
    let line = 1;
    let lineBreak = code.indexOf("\n");
    let from = code.indexOf(word);
    while (from !== -1) {
      const to = from + word.length;
      while (lineBreak !== -1 && lineBreak < from) {
        line += 1;
        lineBreak = code.indexOf("\n", lineBreak + 1);
      }
      const withinLimit = limit.size === 0 || limit.has(line);
      const overlaps = taken.some((r) => from < r.end && to > r.start);

      if (withinLimit && !overlaps) {
        taken.push({ start: from, end: to });
        out.push({ start: from, end: to, properties: { class: "cb-word" } });
      }
      from = code.indexOf(word, from + word.length);
    }
  }

  return out.toSorted((a, b) => a.start - b.start);
}

/**
 * Strips `[!code ...]` notation from a copy payload: the transformer already
 * drops it from RENDERED output, but the raw `code` string would paste the
 * comment into someone's editor.
 */
export function stripNotationComments(code: string): string {
  return code
    .split("\n")
    .map((line) => line.replace(/\s*(?:\/\/|#|--|;|%|<!--|\/\*)\s*\[!code[^\]]*\]\s*(?:-->|\*\/)?\s*$/, ""))
    .join("\n");
}

/**
 * Plain, unhighlighted lines. One token per line, no colour.
 *
 * This is both the `highlight={false}` renderer and the first paint of a
 * streaming block, so the tail of a stream is readable before its grammar pass
 * lands and no frame is ever blank.
 */
export function toPlainLines(code: string, startLine = 1): CodeBlockLine[] {
  return normalizeCode(code)
    .split("\n")
    .map((text, index) => ({
      tokens: text ? [{ content: text }] : [],
      number: startLine + index,
      text,
    }));
}

/**
 * Pulls `code` and `language` out of the props react-markdown gives a `pre`:
 * the glue every AI chat app writes by hand, shipped here instead. Tolerant by
 * construction, because a still-streaming fence has no closing delimiter and
 * often no language yet, and must render as plain text rather than throw.
 */
export function markdownCodeProps(props: { children?: ReactNode; className?: string }): { code: string; language?: string } {
  let language: string | undefined;
  let code = "";

  /* The declared type is not a promise here: a markdown renderer may hand a
     non-string className through, which must not throw. */
  const readClassName = (value: string | undefined): void => {
    const className = z.string().safeParse(value);
    if (!className.success || language) return;
    const [, name] = className.data.match(/(?:^|\s)language-([\w+#-]+)/) ?? [];
    language = name;
  };

  const walk = (node: ReactNode): void => {
    for (const child of Children.toArray(node)) {
      if (isValidElement<{ className?: string; children?: ReactNode }>(child)) {
        readClassName(child.props.className);
        walk(child.props.children);
        continue;
      }
      const text = z.union([z.string(), z.number()]).safeParse(child);
      if (text.success) code += String(text.data);
    }
  };

  readClassName(props.className);
  walk(props.children);

  return { code: code.replace(/\n$/, ""), language };
}

/** One segment of a markdown string: prose, or a fenced code block. */
export type CodeBlockMarkdownPart = {
  type: "text" | "code";
  content: string;
  language?: string;
  /** True for a fence whose closing delimiter has not arrived yet. */
  open: boolean;
};

/**
 * Splits markdown into prose and fenced code, for transcripts that render a
 * raw assistant message without a markdown dependency. The unterminated
 * trailing fence is the point: mid-stream it comes back as a code part flagged
 * `open`, instead of being dropped or read as prose.
 */
export function markdownFences(markdown: string): CodeBlockMarkdownPart[] {
  const parts: CodeBlockMarkdownPart[] = [];
  const lines = markdown.split("\n");

  /* Empty outside a fence. */
  let opener = "";
  let language: string | undefined;
  let buffer: string[] = [];

  const flushText = () => {
    const text = buffer.join("\n").trim();
    if (text) parts.push({ type: "text", content: text, open: false });
    buffer = [];
  };

  const flushCode = (open: boolean) => {
    parts.push({
      type: "code",
      content: buffer.join("\n"),
      language,
      open,
    });
    buffer = [];
    language = undefined;
  };

  for (const line of lines) {
    /* CommonMark fences: three or more backticks OR tildes. The closer must
       repeat the opener's character at least as many times, or a \`\`\`\`
       fence containing \`\`\` examples would close three lines early. */
    const [, marker, info] = line.match(/^\s*(`{3,}|~{3,})([\w+#-]*)\s*$/) ?? [];

    if (marker && !opener) {
      flushText();
      opener = marker;
      language = info || undefined;
      continue;
    }

    if (marker && marker.startsWith(opener.charAt(0)) && marker.length >= opener.length && !info) {
      flushCode(false);
      opener = "";
      continue;
    }

    buffer.push(line);
  }

  /* A fence still open at the end of the string is the streaming case: the
     closing delimiter has not arrived. Reporting it as code with `open` set is
     what lets a transcript render the partial block instead of dropping it. */
  if (opener) flushCode(true);
  else flushText();

  return parts;
}

/* -------------------------------------------------------------------------- */
/*                                   Engine                                    */
/* -------------------------------------------------------------------------- */

type HighlighterLike = Pick<HighlighterCore, "codeToHast" | "getLoadedLanguages" | "loadLanguage" | "loadTheme">;

let highlighterPromise: Promise<HighlighterLike> | null = null;
const loadedLanguages = new Set<string>();
const loadedThemes = new Set<string>();

/**
 * One highlighter per page, on the JavaScript regex engine: oniguruma needs
 * WebAssembly, which forces `'wasm-unsafe-eval'` into every consumer's CSP.
 * `forgiving` keeps an inexpressible grammar pattern from taking the block
 * down.
 */
async function loadHighlighter(): Promise<HighlighterLike> {
  if (!highlighterPromise) {
    highlighterPromise = (async () => {
      const [{ createHighlighterCore }, { createJavaScriptRegexEngine }] = await Promise.all([
        import("shiki/core"),
        import("shiki/engine/javascript"),
      ]);

      return createHighlighterCore({
        themes: [],
        langs: [],
        engine: createJavaScriptRegexEngine({ forgiving: true }),
      });
    })();
    // A failed load is not kept, so the next block tries again.
    highlighterPromise.catch(() => {
      highlighterPromise = null;
    });
  }

  return highlighterPromise;
}

/**
 * Themes register per name, on demand, exactly like languages.
 *
 * Baking the FIRST caller's pair into the singleton looks correct until a page
 * holds two blocks with different `themes` props: the second silently renders
 * in the first one's colours, because the singleton never learns about the
 * request. Loading by name makes every block's prop actually mean something.
 */
const warnedThemes = new Set<string>();

async function ensureTheme(highlighter: HighlighterLike, name: string, side: keyof CodeBlockThemes): Promise<string> {
  /* Falls back to the MATCHING side (an unknown dark theme used to fall back
     to github-light, silently rendering light colours in dark mode). */
  const resolved = Object.hasOwn(codeBlockThemes, name) ? name : DEFAULT_CODE_BLOCK_THEMES[side];
  if (resolved !== name && process.env.NODE_ENV !== "production" && !warnedThemes.has(name)) {
    warnedThemes.add(name);
    console.warn(
      `[code-block] Unknown theme "${name}" - falling back to "${resolved}". Register it in codeBlockThemes to use it.`,
    );
  }
  if (loadedThemes.has(resolved)) return resolved;
  const load = codeBlockThemes[resolved];
  if (!load) throw new Error(`[code-block] Theme "${resolved}" is not registered`);
  await highlighter.loadTheme(await load());
  loadedThemes.add(resolved);
  return resolved;
}

async function ensureLanguage(
  highlighter: HighlighterLike,
  language: string,
  loader: () => Promise<LanguageInput>,
): Promise<void> {
  if (loadedLanguages.has(language)) return;
  await highlighter.loadLanguage(await loader());
  loadedLanguages.add(language);
}

/* -------------------------------------------------------------------------- */
/*                            hast to normalised lines                         */
/* -------------------------------------------------------------------------- */

/* shiki's own hast, reached through the call that returns it. */
type HastRoot = ReturnType<HighlighterCore["codeToHast"]>;
type HastElement = Extract<HastRoot["children"][number], { type: "element" }>;

const FONT_STYLE_BY_DECLARATION: Record<string, CodeBlockFontStyle> = {
  "font-style:italic": "italic",
  "font-weight:bold": "bold",
  "text-decoration:underline": "underline",
};

/** shiki writes `class` as a string, hast utilities as a list. */
const classListSchema = z.union([
  z.string().transform((value) => value.split(/\s+/).filter(Boolean)),
  z.array(z.coerce.string()),
]);

const LEVELS: readonly CodeBlockLevel[] = ["error", "warning", "info"];

/** Splits shiki's inline `style` string into the fields a token carries. */
function readTokenStyle(style: DataValue): Omit<CodeBlockToken, "content"> {
  const text = z.string().safeParse(style);
  if (!text.success) return {};

  const out: Omit<CodeBlockToken, "content"> = {};
  for (const declaration of text.data.split(";")) {
    const trimmed = declaration.trim();
    if (!trimmed) continue;

    const separator = trimmed.indexOf(":");
    if (separator === -1) continue;

    const property = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim();

    if (property === "color") out.color = value;
    else if (property === "--shiki-dark") out.colorDark = value;
    else {
      const fontStyle = FONT_STYLE_BY_DECLARATION[`${property}:${value}`];
      if (fontStyle) out.fontStyle = fontStyle;
    }
  }
  return out;
}

/**
 * shiki emits raw `class` (string or array), not hast's `className`; reading
 * only `className` finds nothing, which looks like a transformer that never
 * ran.
 */
function classListOf(node: HastElement): string[] {
  const parsed = classListSchema.safeParse(node.properties?.class ?? node.properties?.className);
  return parsed.success ? parsed.data : [];
}

/** Maps the classes shiki transformers put on a line onto line state. */
function stateFromClasses(classes: string[]): CodeBlockLineState | undefined {
  const state: CodeBlockLineState = {};
  if (classes.includes("highlighted")) state.highlighted = true;
  if (classes.includes("focused")) state.focused = true;
  if (classes.includes("diff")) {
    if (classes.includes("add")) state.diff = "add";
    else if (classes.includes("remove")) state.diff = "remove";
  }
  for (const level of LEVELS) {
    if (classes.includes(level)) state.level = level;
  }
  return Object.keys(state).length ? state : undefined;
}

function collectTokens(node: HastElement, out: CodeBlockToken[], inWord: boolean): void {
  for (const child of node.children) {
    if (child.type === "text") {
      if (!child.value) continue;
      out.push(inWord ? { content: child.value, word: true } : { content: child.value });
      continue;
    }
    if (child.type !== "element") continue;

    const classes = classListOf(child);
    const childInWord = inWord || classes.includes("cb-word");
    const style = readTokenStyle(child.properties?.style);
    const hasStyle = Boolean(style.color || style.colorDark || style.fontStyle);

    /* A styled leaf is a token; a wrapper (a decoration span) is descended into
       so its own children keep their individual colours. */
    const texts = child.children.filter((grandChild) => grandChild.type === "text");

    if (hasStyle && texts.length === child.children.length) {
      const content = texts.map((grandChild) => grandChild.value).join("");
      if (!content) continue;
      out.push({
        content,
        ...style,
        ...(childInWord ? { word: true } : {}),
      });
      continue;
    }

    collectTokens(child, out, childInWord);
  }
}

function findCodeElement(children: HastRoot["children"]): HastElement | undefined {
  for (const child of children) {
    if (child.type !== "element") continue;
    if (child.tagName === "code") return child;
    const found = findCodeElement(child.children);
    if (found) return found;
  }
  return undefined;
}

/* -------------------------------------------------------------------------- */
/*                              Identity reuse                                 */
/* -------------------------------------------------------------------------- */

const MAX_TRACKED_DOCUMENTS = 24;

/**
 * Previous result per option signature, so a growing stream can reuse lines.
 * Keyed WITH the caller's instanceKey: without it, two same-configured blocks
 * evicted each other's entry on every interleaved pass. Bounded above because
 * module state outlives requests on the server.
 */
const previousDocuments = new Map<string, CodeBlockLine[]>();

function sameLine(a: CodeBlockLine, b: CodeBlockLine): boolean {
  if (a.number !== b.number || a.text !== b.text) return false;
  if (a.tokens.length !== b.tokens.length) return false;
  if (JSON.stringify(a.state ?? null) !== JSON.stringify(b.state ?? null)) {
    return false;
  }
  return a.tokens.every((left, index) => {
    const right = b.tokens.at(index);
    return (
      left.content === right?.content &&
      left.color === right.color &&
      left.colorDark === right.colorDark &&
      left.fontStyle === right.fontStyle &&
      left.word === right.word
    );
  });
}

/**
 * Swaps freshly built lines for the previous pass's objects where nothing
 * changed. This is why streaming is cheap: the row is a reference-equality
 * `memo`, so without this, appending one token to a 400 line file re-renders
 * 400 subtrees per chunk.
 */
function reuseUnchangedLines(key: string, next: CodeBlockLine[]): CodeBlockLine[] {
  const previous = previousDocuments.get(key);

  if (previous) {
    next.forEach((line, index) => {
      const before = previous.at(index);
      if (before && sameLine(before, line)) next[index] = before;
    });
  }

  previousDocuments.set(key, next);
  for (const oldest of previousDocuments.keys()) {
    if (previousDocuments.size <= MAX_TRACKED_DOCUMENTS) break;
    previousDocuments.delete(oldest);
  }

  return next;
}

/* -------------------------------------------------------------------------- */
/*                                highlightCode                                */
/* -------------------------------------------------------------------------- */

function applyPropState(lines: CodeBlockLine[], options: CodeBlockHighlightOptions): void {
  const highlighted = parseLineSpec(options.highlightedLines);
  const focused = parseLineSpec(options.focusedLines);
  const added = parseLineSpec(options.diff?.added);
  const removed = parseLineSpec(options.diff?.removed);
  const levels = {
    error: parseLineSpec(options.lineLevels?.error),
    warning: parseLineSpec(options.lineLevels?.warning),
    info: parseLineSpec(options.lineLevels?.info),
  };

  lines.forEach((line, index) => {
    const source = index + 1;
    const state: CodeBlockLineState = { ...line.state };

    if (highlighted.has(source)) state.highlighted = true;
    if (focused.has(source)) state.focused = true;
    if (added.has(source)) state.diff = "add";
    else if (removed.has(source)) state.diff = "remove";
    for (const level of LEVELS) {
      if (levels[level].has(source)) state.level = level;
    }

    line.state = Object.keys(state).length ? state : undefined;
  });
}

/**
 * Highlights `code` into the renderer's line shape. Built on `codeToHast` so
 * consumer transformers run and their line classes land in `line.state`,
 * making prop state and `[!code ++]` notation one feature, not two code
 * paths. Safe in a server component: the result is plain JSON.
 */
export async function highlightCode(code: string, options: CodeBlockHighlightOptions = {}): Promise<CodeBlockLine[]> {
  const source = normalizeCode(code);
  const startLine = options.startLine ?? 1;
  const language = resolveCodeBlockLanguage(options.language);

  const loader = language ? codeBlockLanguages[language] : undefined;
  if (!language || !loader) return toPlainLines(source, startLine);

  const themes = options.themes ?? DEFAULT_CODE_BLOCK_THEMES;
  const signature = JSON.stringify([
    options.instanceKey ?? null,
    language,
    themes,
    startLine,
    options.highlightedLines ?? null,
    options.highlightedWords ?? null,
    options.focusedLines ?? null,
    options.diff ?? null,
    options.lineLevels ?? null,
    (options.transformers ?? []).length,
  ]);

  let root: HastRoot;
  try {
    const highlighter = await loadHighlighter();
    const [light, dark] = await Promise.all([
      ensureTheme(highlighter, themes.light, "light"),
      ensureTheme(highlighter, themes.dark, "dark"),
    ]);
    await ensureLanguage(highlighter, language, loader);

    root = highlighter.codeToHast(source, {
      lang: language,
      themes: { light, dark },
      defaultColor: "light",
      cssVariablePrefix: "--shiki-",
      /* shiki gives a line 500ms, which counts the grammar's first compile: in
         Safari the first lines ran out of it and came back half-colored. */
      tokenizeTimeLimit: 5000,
      decorations: buildWordDecorations(source, options.highlightedWords),
      ...(options.transformers?.length ? { transformers: options.transformers } : {}),
    });
  } catch {
    /* A missing grammar, an unloadable theme or a transformer throwing must not
       take the surface down. Plain text is always readable. */
    return toPlainLines(source, startLine);
  }

  const codeElement = findCodeElement(root.children);
  if (!codeElement) return toPlainLines(source, startLine);

  const lines: CodeBlockLine[] = [];
  for (const child of codeElement.children) {
    if (child.type !== "element") continue;
    const tokens: CodeBlockToken[] = [];
    collectTokens(child, tokens, false);
    lines.push({
      tokens,
      number: startLine + lines.length,
      text: tokens.map((token) => token.content).join(""),
      state: stateFromClasses(classListOf(child)),
    });
  }

  if (!lines.length) return toPlainLines(source, startLine);

  applyPropState(lines, options);
  return reuseUnchangedLines(signature, lines);
}

export type CodeBlockPreloadOptions = {
  /** Grammars to load (any spelling `resolveCodeBlockLanguage` accepts). Defaults to every registered language. */
  readonly languages?: readonly string[];
  readonly themes?: CodeBlockThemes;
};

/**
 * Loads the engine, a theme pair and grammars ahead of time: for a server's hot path, or a
 * build tool where a lazy `import()` stops working after startup.
 */
export async function preloadCodeBlockHighlighter(options: CodeBlockPreloadOptions = {}): Promise<void> {
  const highlighter = await loadHighlighter();
  const themes = options.themes ?? DEFAULT_CODE_BLOCK_THEMES;
  await Promise.all([ensureTheme(highlighter, themes.light, "light"), ensureTheme(highlighter, themes.dark, "dark")]);
  for (const requested of options.languages ?? Object.keys(codeBlockLanguages)) {
    const language = resolveCodeBlockLanguage(requested);
    const loader = language === undefined ? undefined : codeBlockLanguages[language];
    if (language !== undefined && loader !== undefined) await ensureLanguage(highlighter, language, loader);
  }
}

/** Test seam: drops the singleton and every cached document. */
export function resetCodeBlockHighlighter(): void {
  highlighterPromise = null;
  loadedLanguages.clear();
  loadedThemes.clear();
  previousDocuments.clear();
}

/* -------------------------------------------------------------------------- */
/*                                    ANSI                                     */
/* -------------------------------------------------------------------------- */

/**
 * The 16 SGR colour slots. Each paints as `var(--code-ansi-<slot>, var(<token>))`: a consumer
 * retints terminal output with `--code-ansi-red` and friends, and the fallback is a design
 * token, so it follows the theme. The bright slots share their base slot's token.
 */
type AnsiColor = { slot: string; token: string };

/** In SGR order: the eight normal slots, then the eight bright ones. */
const ANSI_PALETTE: readonly AnsiColor[] = [
  { slot: "black", token: "--muted-foreground" },
  { slot: "red", token: "--tone-red" },
  { slot: "green", token: "--tone-green" },
  { slot: "yellow", token: "--tone-yellow" },
  { slot: "blue", token: "--tone-blue" },
  { slot: "magenta", token: "--tone-violet" },
  { slot: "cyan", token: "--tone-teal" },
  { slot: "white", token: "--foreground" },
  { slot: "bright-black", token: "--muted-foreground" },
  { slot: "bright-red", token: "--tone-red" },
  { slot: "bright-green", token: "--tone-green" },
  { slot: "bright-yellow", token: "--tone-yellow" },
  { slot: "bright-blue", token: "--tone-blue" },
  { slot: "bright-magenta", token: "--tone-violet" },
  { slot: "bright-cyan", token: "--tone-teal" },
  { slot: "bright-white", token: "--foreground" },
];

function ansiSlotColor({ slot, token }: AnsiColor): string {
  return `var(--code-ansi-${slot}, var(${token}))`;
}

const ANSI_SLOT_COLORS: readonly string[] = ANSI_PALETTE.map(ansiSlotColor);

/** Foreground SGR code (30-37, 90-97) to its themed colour. The token follows the theme, so both sides share it. */
const ANSI_FOREGROUNDS = new Map(
  ANSI_PALETTE.map((entry, index) => {
    const color = ansiSlotColor(entry);
    return [index < 8 ? 30 + index : 82 + index, { color, colorDark: color }];
  }),
);

/** One channel of the xterm colour cube, as two hex digits. */
function cubeStep(step: number): string {
  return (step === 0 ? 0 : 55 + step * 40).toString(16).padStart(2, "0");
}

/** xterm 256-colour index to hex, computed rather than tabled. */
function ansi256(index: number): string | undefined {
  if (index < 16) return ANSI_SLOT_COLORS.at(index);
  if (index >= 232) {
    const v = 8 + (index - 232) * 10;
    const h = v.toString(16).padStart(2, "0");
    return `#${h}${h}${h}`;
  }
  const n = index - 16;
  /* The cube's six steps: 0, 95, 135, 175, 215, 255. */
  return `#${cubeStep(Math.floor(n / 36))}${cubeStep(Math.floor(n / 6) % 6)}${cubeStep(n % 6)}`;
}

// The terminal's escape and bell, by name: a regex literal holds no control character.
const ESC = "\u001b";
const BEL = "\u0007";
const SGR_RE = new RegExp(`${ESC}\\[([0-9;]*)m`, "g");
/* Everything except SGR (the trailing `m`), which the tokenizer consumes -
   this regex once matched SGR too and silently stripped every colour. */
const OTHER_ESCAPES_RE = new RegExp(
  `${ESC}(?:\\[(?![0-9;]*m)[0-9;?]*[A-Za-z]|\\][^${BEL}]*(?:${BEL}|${ESC}\\\\)|[()][0-9A-B])`,
  "g",
);

type AnsiStyle = {
  color?: string;
  colorDark?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
};

/** Folds one SGR sequence's parameters (`1;38;5;196`) into the style. */
function applySgr(style: AnsiStyle, sequence: string): void {
  const params = sequence.split(";").map(Number);
  /* Parameters already read as part of an extended colour. */
  let consumed = 0;

  for (const [i, code] of params.entries()) {
    if (consumed > 0) {
      consumed -= 1;
      continue;
    }
    const foreground = ANSI_FOREGROUNDS.get(code);

    if (code === 0) {
      delete style.color;
      delete style.colorDark;
      style.bold = style.italic = style.underline = false;
    } else if (code === 1) style.bold = true;
    else if (code === 3) style.italic = true;
    else if (code === 4) style.underline = true;
    else if (code === 22) style.bold = false;
    else if (code === 23) style.italic = false;
    else if (code === 24) style.underline = false;
    else if (code === 39) {
      delete style.color;
      delete style.colorDark;
    } else if (foreground) {
      Object.assign(style, foreground);
    } else if (code === 38 && params[i + 1] === 5) {
      style.color = style.colorDark = ansi256(params[i + 2] ?? 0);
      consumed = 2;
    } else if (code === 38 && params[i + 1] === 2) {
      const [r, g, b] = [params[i + 2] ?? 0, params[i + 3] ?? 0, params[i + 4] ?? 0];
      const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
      style.color = style.colorDark = hex;
      consumed = 4;
    } else if (code === 48 && (params[i + 1] === 5 || params[i + 1] === 2)) {
      consumed = params[i + 1] === 5 ? 2 : 4;
    }
    /* 40-47 / 100-107 backgrounds: consumed by falling through. */
  }
}

function fontStyleOf(style: AnsiStyle): CodeBlockFontStyle | undefined {
  if (style.bold) return "bold";
  if (style.italic) return "italic";
  if (style.underline) return "underline";
  return undefined;
}

/**
 * Terminal output with SGR colour codes, as renderable lines: feed the result
 * to the `lines` prop. Covers what agent stdout actually uses - 30-37 / 90-97
 * foregrounds, 38;5;n and 38;2;r;g;b, bold, italic, underline and resets.
 * Backgrounds and cursor movements are STRIPPED rather than rendered: a code
 * surface has its own background, and a partial screen-drawing stream is
 * better read as text than half-drawn.
 */
export function ansiToLines(text: string, startLine = 1): CodeBlockLine[] {
  const clean = normalizeCode(text).replace(OTHER_ESCAPES_RE, "");

  return clean.split("\n").map((raw, index) => {
    const tokens: CodeBlockToken[] = [];
    const style: AnsiStyle = {};
    let plain = "";

    /* Splitting on the capture group alternates text and SGR parameters. */
    for (const [position, part] of raw.split(SGR_RE).entries()) {
      if (position % 2 === 1) {
        applySgr(style, part);
      } else if (part) {
        plain += part;
        tokens.push({
          content: part,
          color: style.color,
          colorDark: style.colorDark,
          fontStyle: fontStyleOf(style),
        });
      }
    }

    return { number: startLine + index, text: plain, tokens };
  });
}

/* -------------------------------------------------------------------------- */
/*                                Unified diff                                 */
/* -------------------------------------------------------------------------- */

export type CodeBlockPatchFile = {
  /** New-side path, or the old one for a deletion. */
  file: string;
  /** Unified view: context, removed and added lines with dual gutter labels. */
  lines: CodeBlockLine[];
  added: number;
  removed: number;
  hunks: { header: string; at: number }[];
};

/**
 * A `git diff` / unified patch, as renderable per-file line sets: feed each
 * file's `lines` to the `lines` prop and the diff tints, `+`/`-` glyphs and
 * dual old/new gutter numbers all come from the parse - no `diff` prop
 * arithmetic against a hand-concatenated string. Tokens are plain; patches
 * read by tint, not grammar.
 */
export function parseUnifiedDiff(patch: string): CodeBlockPatchFile[] {
  const files: CodeBlockPatchFile[] = [];
  let current: CodeBlockPatchFile | null = null;
  /* The last `---` path: what a deletion in a plain (non-git) patch is named. */
  let oldPath: string | undefined;
  let oldNumber = 0;
  let newNumber = 0;
  /* The rows the hunk being read still owes each side, by its header (a
     count left out is 1). */
  let oldLeft = 0;
  let newLeft = 0;
  let width = 4;

  const push = (
    file: CodeBlockPatchFile,
    text: string,
    state: CodeBlockLineState | undefined,
    gutter: string,
    tokens: CodeBlockToken[] = [{ content: text }],
  ) => {
    file.lines.push({
      number: file.lines.length + 1,
      text,
      tokens,
      state,
      gutter,
    });
  };
  const pad = (value: number | null) => (value === null ? "" : String(value)).padStart(width);
  const row = (file: CodeBlockPatchFile, raw: string) => {
    if (raw.startsWith("+")) {
      push(file, raw.slice(1), { diff: "add" }, `${pad(null)} ${pad(newNumber)}`);
      newNumber += 1;
      newLeft -= 1;
      file.added += 1;
    } else if (raw.startsWith("-")) {
      push(file, raw.slice(1), { diff: "remove" }, `${pad(oldNumber)} ${pad(null)}`);
      oldNumber += 1;
      oldLeft -= 1;
      file.removed += 1;
    } else {
      push(file, raw.slice(1), undefined, `${pad(oldNumber)} ${pad(newNumber)}`);
      oldNumber += 1;
      newNumber += 1;
      oldLeft -= 1;
      newLeft -= 1;
    }
  };

  for (const raw of normalizeCode(patch).split("\n")) {
    /* A row the hunk still owes is read by its first character, so a removed
       `-- comment` or an added `++x` is a row, never a header; a blank one is
       a context line whose space an editor trimmed. */
    const owed = raw === "" ? oldLeft > 0 && newLeft > 0 : (oldLeft > 0 || newLeft > 0) && /^[-+ ]/.test(raw);
    if (current && owed) {
      row(current, raw);
      continue;
    }

    const [, gitPath] = raw.match(/^diff --git a\/.+ b\/(.+)$/) ?? [];
    const [, plusPath] = raw.match(/^\+\+\+ (?:b\/)?(.+)$/) ?? [];
    if (gitPath !== undefined || plusPath !== undefined) {
      const name = gitPath ?? (plusPath === "/dev/null" ? oldPath : plusPath);
      if (name !== undefined && (!current || current.file !== name)) {
        current = { file: name, lines: [], added: 0, removed: 0, hunks: [] };
        files.push(current);
      }
      oldPath = undefined;
      oldLeft = 0;
      newLeft = 0;
      continue;
    }
    const [, minusPath] = raw.match(/^--- (?:a\/)?(.+)$/) ?? [];
    if (minusPath !== undefined && minusPath !== "/dev/null") {
      oldPath = minusPath;
    }
    if (/^(---|index |old mode|new mode|new file|deleted file|similarity|rename |Binary )/.test(raw)) {
      continue;
    }

    const hunkRanges = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;
    const hunk = raw.match(hunkRanges);
    if (hunk && current) {
      const [ranges, oldStart, oldCount, newStart, newCount] = hunk;
      oldNumber = Number(oldStart);
      newNumber = Number(newStart);
      oldLeft = Number(oldCount ?? 1);
      newLeft = Number(newCount ?? 1);
      width = Math.max(String(oldNumber + Number(oldCount ?? 0)).length, String(newNumber + Number(newCount ?? 0)).length, 2);
      current.hunks.push({ header: raw, at: current.lines.length + 1 });
      /* The whole header: the ranges mark the row as a hunk, so the
         enclosing declaration git puts after them (muted) never reads as a
         line of code. */
      const context = raw.replace(hunkRanges, "");
      push(
        current,
        raw,
        { level: "info" },
        `${"·".padStart(width)} ${"·".padStart(width)}`,
        context.trim()
          ? [
              { content: ranges },
              {
                content: context,
                color: "var(--muted-foreground)",
                colorDark: "var(--muted-foreground)",
              },
            ]
          : [{ content: raw }],
      );
      continue;
    }
    /* Past its hunk's rows a blank line is the patch's last newline or a gap
       between files, never a line of its own; a row its header counted too
       few of still shows. */
    if (current && /^[-+ ]/.test(raw)) row(current, raw);
  }

  return files;
}
