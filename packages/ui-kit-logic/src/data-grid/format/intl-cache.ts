/**
 * The `Intl.NumberFormat` cache the grid's formatters share, and the whitespace rule every one of them applies. Building a
 * formatter is slow and a table formats thousands of cells, so each locale and option set is built once (Flyweight).
 * ICU versions disagree on which space they write (U+00A0, U+202F, U+2009), and server-rendered text must equal the
 * first client render, so the output is normalised to U+0020 (the web kit's `normalizeIntlSpacing` does the same).
 */

/** The space characters ICU versions use interchangeably: no-break, figure, thin, hair and narrow no-break. */
const INTL_SPACE_VARIANTS = /[\u00A0\u2007\u2009\u200A\u202F]/gu;

/** The most formatters kept; past it the cache starts again, so a stream of distinct options cannot grow memory. */
const MAX_CACHED_FORMATTERS = 256;

const numberFormatters = new Map<string, Intl.NumberFormat>();

/** `text` with every ICU space variant replaced by a plain space. */
export function normalizeIntlSpace(text: string): string {
  return text.replace(INTL_SPACE_VARIANTS, " ");
}

/** The `Intl.NumberFormat` for `locale` and `options`, built once per distinct pair. */
export function cachedNumberFormat(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${locale}\u0000${JSON.stringify(options)}`;
  const cached = numberFormatters.get(key);
  if (cached !== undefined) {
    return cached;
  }
  const formatter = new Intl.NumberFormat(locale, options);
  if (numberFormatters.size >= MAX_CACHED_FORMATTERS) {
    numberFormatters.clear();
  }
  numberFormatters.set(key, formatter);
  return formatter;
}

/** Whether the parts Intl wrote for a value contain a minus sign: the value reads as negative once rounded. */
export function partsShowMinus(parts: readonly Intl.NumberFormatPart[]): boolean {
  return parts.some((part) => part.type === "minusSign");
}

/** The text of `parts` without its minus sign, for the parentheses style. */
export function partsWithoutMinus(parts: readonly Intl.NumberFormatPart[]): string {
  return parts
    .filter((part) => part.type !== "minusSign")
    .map((part) => part.value)
    .join("");
}
