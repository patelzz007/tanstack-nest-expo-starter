// Every example's source, coloured at generate time so the phone never runs a highlighter. Shiki reads each source with
// One Dark Pro, and each colour is named by what it marks (its role): the phone draws a role with its own token
// (`text-code-<role>`), so no colour literal reaches the app.

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { createHighlighter, type BundledLanguage, type BundledTheme, type HighlighterGeneric } from "shiki";
import { z } from "zod";

/** The roles, in the order of the app's `CodeRoleSchema`: a token stores its role's position. */
export const CODE_ROLES: readonly string[] = [
  "plain",
  "keyword",
  "function",
  "constant",
  "string",
  "comment",
  "tag",
  "parameter",
];

/** One Dark Pro's colours, by the role each marks. */
export const ONE_DARK_PRO_ROLES: ReadonlyMap<string, string> = new Map([
  ["#ABB2BF", "plain"],
  ["#C678DD", "keyword"],
  ["#56B6C2", "keyword"],
  ["#61AFEF", "function"],
  ["#D19A66", "constant"],
  ["#98C379", "string"],
  ["#7F848E", "comment"],
  ["#E06C75", "tag"],
  ["#E5C07B", "parameter"],
]);

const THEME = "one-dark-pro";
export const SNIPPET_LANGUAGES: readonly ["tsx", "typescript", "python", "sql", "bash"] = [
  "tsx",
  "typescript",
  "python",
  "sql",
  "bash",
];

/** Between two tokens of a line (the app's `TOKEN_SEPARATOR`). */
export const TOKEN_SEPARATOR = "\u001f";

export type Highlighter = HighlighterGeneric<BundledLanguage, BundledTheme>;

export function loadHighlighter(): Promise<Highlighter> {
  return createHighlighter({ themes: [THEME], langs: [...SNIPPET_LANGUAGES] });
}

/** The role position of a theme colour; an unknown colour fails the build, so a theme change is noticed. */
export function rolePositionOf(color: string | undefined, file: string): number {
  const position = CODE_ROLES.indexOf(ONE_DARK_PRO_ROLES.get(String(color).toUpperCase()) ?? "");
  if (position < 0) {
    throw new Error(`${file}: Shiki coloured a token ${String(color)}, which no code role names`);
  }
  return position;
}

/**
 * `source` in the app's compact form: lines joined by "\n", each line's tokens (neighbours of one role merged) joined
 * by `TOKEN_SEPARATOR`, each a role digit then its text.
 */
export function highlightSource(
  highlighter: Highlighter,
  source: string,
  file: string,
  language: BundledLanguage = "tsx",
): string {
  if (source.includes(TOKEN_SEPARATOR)) {
    throw new Error(`${file}: the source holds the unit separator (U+001F), which the colouring uses between tokens`);
  }
  return highlighter
    .codeToTokensBase(source.replace(/\n$/u, ""), { lang: language, theme: THEME })
    .map((line): string => {
      const merged: { readonly role: number; readonly text: string }[] = [];
      for (const token of line) {
        const role = rolePositionOf(token.color, file);
        const last = merged.at(-1);
        if (last?.role === role) merged.splice(-1, 1, { role, text: `${last.text}${token.content}` });
        else merged.push({ role, text: token.content });
      }
      return merged.map(({ role, text }): string => `${String(role)}${text}`).join(TOKEN_SEPARATOR);
    })
    .join("\n");
}

export const SnippetSchema = z.strictObject({
  id: z.string().min(1),
  language: z.enum(SNIPPET_LANGUAGES),
  code: z.string(),
});

export type Snippet = z.output<typeof SnippetSchema>;

/** A component's `snippets.json` (code its examples show inside a code block), or none. */
export function readSnippets(folder: string): readonly Snippet[] {
  const file = path.join(folder, "snippets.json");
  return existsSync(file) ? z.array(SnippetSchema).parse(JSON.parse(readFileSync(file, "utf8"))) : [];
}
