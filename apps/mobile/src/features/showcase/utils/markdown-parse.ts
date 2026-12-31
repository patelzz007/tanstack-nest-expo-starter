// The showcase's written content as a small, typed tree. `marked`'s lexer reads it (GitHub-flavoured: tables,
// strikethrough); its output is a third-party shape, so it is validated with zod before anything reads it. A token the
// showcase does not draw is kept as its raw text.

import { lexer } from "marked";
import { z } from "zod";

/** Inline content: text and its emphasis, code, links and line breaks. */
export type MarkdownInline =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "strong"; readonly children: readonly MarkdownInline[] }
  | { readonly kind: "emphasis"; readonly children: readonly MarkdownInline[] }
  | { readonly kind: "strike"; readonly children: readonly MarkdownInline[] }
  | { readonly kind: "code"; readonly text: string }
  | { readonly kind: "link"; readonly href: string; readonly children: readonly MarkdownInline[] }
  | { readonly kind: "break" };

/** Block content: paragraphs, headings, code blocks, quotes, lists, rules and tables. */
export type MarkdownBlock =
  | { readonly kind: "paragraph"; readonly children: readonly MarkdownInline[] }
  | { readonly kind: "heading"; readonly level: number; readonly children: readonly MarkdownInline[] }
  | { readonly kind: "code"; readonly text: string; readonly language: string | null }
  | { readonly kind: "quote"; readonly blocks: readonly MarkdownBlock[] }
  | {
      readonly kind: "list";
      readonly ordered: boolean;
      readonly start: number;
      readonly items: readonly (readonly MarkdownBlock[])[];
    }
  | { readonly kind: "rule" }
  | {
      readonly kind: "table";
      readonly header: readonly (readonly MarkdownInline[])[];
      readonly rows: readonly (readonly (readonly MarkdownInline[])[])[];
    };

/** The token fields the showcase reads (`marked` adds more; they are ignored). */
interface RawToken {
  readonly type: string;
  readonly raw: string;
  readonly text?: string | undefined;
  readonly depth: number;
  readonly lang?: string | undefined;
  readonly href: string;
  readonly ordered?: boolean | undefined;
  readonly start?: number | "" | undefined;
  readonly tokens: readonly RawToken[];
  readonly items: readonly RawToken[];
  readonly header: readonly RawTableCell[];
  readonly rows: readonly (readonly RawTableCell[])[];
}

interface RawTableCell {
  readonly tokens: readonly RawToken[];
}

const RawTokenSchema: z.ZodType<RawToken> = z.lazy(() =>
  z.object({
    type: z.string(),
    raw: z.string(),
    text: z.string().optional(),
    depth: z.number().int().default(1),
    lang: z.string().optional(),
    href: z.string().default(""),
    ordered: z.boolean().optional(),
    start: z.union([z.number().int(), z.literal("")]).optional(),
    tokens: z.array(RawTokenSchema).default([]),
    items: z.array(RawTokenSchema).default([]),
    header: z.array(RawTableCellSchema).default([]),
    rows: z.array(z.array(RawTableCellSchema)).default([]),
  }),
);

const RawTableCellSchema: z.ZodType<RawTableCell> = z.lazy(() => z.object({ tokens: z.array(RawTokenSchema) }));

const RawTokensSchema = z.array(RawTokenSchema);

/** The tokens' inline content; `marked` gives no tokens for some, whose text is then used as it is. */
function inlineOf(tokens: readonly RawToken[], fallback: string): MarkdownInline[] {
  return tokens.length === 0 ? [{ kind: "text", text: fallback }] : tokens.flatMap(toInline);
}

function toInline(token: RawToken): MarkdownInline[] {
  const text = token.text ?? token.raw;
  switch (token.type) {
    case "text":
    case "escape":
      return inlineOf(token.tokens, text);
    case "strong":
      return [{ kind: "strong", children: inlineOf(token.tokens, text) }];
    case "em":
      return [{ kind: "emphasis", children: inlineOf(token.tokens, text) }];
    case "del":
      return [{ kind: "strike", children: inlineOf(token.tokens, text) }];
    case "codespan":
      return [{ kind: "code", text }];
    case "image":
      // A picture is drawn as its description.
      return [{ kind: "text", text }];
    case "br":
      return [{ kind: "break" }];
    case "link":
      return [{ kind: "link", href: token.href, children: inlineOf(token.tokens, text) }];
    default:
      // HTML and anything newer than this app: shown as written.
      return [{ kind: "text", text: token.raw }];
  }
}

function toBlocks(tokens: readonly RawToken[]): MarkdownBlock[] {
  return tokens.flatMap(toBlock);
}

function toBlock(token: RawToken): MarkdownBlock[] {
  const text = token.text ?? token.raw;
  switch (token.type) {
    case "space":
      return [];
    case "paragraph":
    case "text":
      return [{ kind: "paragraph", children: inlineOf(token.tokens, text) }];
    case "heading":
      return [{ kind: "heading", level: token.depth, children: inlineOf(token.tokens, text) }];
    case "code":
      return [{ kind: "code", text, language: token.lang === undefined || token.lang === "" ? null : token.lang }];
    case "blockquote":
      return [{ kind: "quote", blocks: toBlocks(token.tokens) }];
    case "list":
      return [
        {
          kind: "list",
          ordered: token.ordered === true,
          start: token.start === undefined || token.start === "" ? 1 : token.start,
          items: token.items.map((item: RawToken): MarkdownBlock[] => toBlocks(item.tokens)),
        },
      ];
    case "hr":
      return [{ kind: "rule" }];
    case "table":
      return [
        {
          kind: "table",
          header: token.header.map((cell: RawTableCell): MarkdownInline[] => inlineOf(cell.tokens, "")),
          rows: token.rows.map((row: readonly RawTableCell[]): MarkdownInline[][] =>
            row.map((cell: RawTableCell): MarkdownInline[] => inlineOf(cell.tokens, "")),
          ),
        },
      ];
    default:
      // HTML and anything newer than this app: its raw text, as a paragraph.
      return [{ kind: "paragraph", children: [{ kind: "text", text: token.raw.trim() }] }];
  }
}

/** Markdown as a block tree. */
export function parseMarkdown(markdown: string): readonly MarkdownBlock[] {
  return markdown.trim() === "" ? [] : toBlocks(RawTokensSchema.parse(lexer(markdown, { gfm: true })));
}

/** Web addresses a tap may open: never `javascript:`, `file:` or app schemes. */
const WebAddressSchema = z.url({ protocol: /^https?$/ });

/** The link's address when it is safe to open, `null` otherwise (a relative link, another scheme). */
export function openableHref(href: string): string | null {
  return WebAddressSchema.safeParse(href).data ?? null;
}
