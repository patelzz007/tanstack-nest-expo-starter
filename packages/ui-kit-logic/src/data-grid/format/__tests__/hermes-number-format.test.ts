// The number formatters on Hermes, React Native's engine (NATIVE-COMPATIBILITY.md). Hermes validates `signDisplay`
// against the ES2020 list, so `"negative"` throws a RangeError, and on iOS `NumberFormat.prototype.formatToParts` is
// unimplemented. A stand-in `Intl.NumberFormat` with both gaps proves that every formatter still writes the right text,
// and an oracle (the parts-based algorithm the formatters used before) proves the text is unchanged on a full ICU.
import * as fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { formatResultText, type FormatResult } from "../format-result";
import { cachedNumberFormat, normalizeIntlSpace } from "../intl-cache";
import {
  CurrencyFormatSpecSchema,
  formatCurrencyValue,
  formatNumberValue,
  formatPercentageValue,
  NumberFormatSpecSchema,
  PercentageFormatSpecSchema,
  type NegativeStyle,
  type NumberFormatInput,
} from "../number-format";

const FullIcuNumberFormat = Intl.NumberFormat;

/** How many formatters the stand-in has built, and with which sign displays. */
const built: string[] = [];

/** `Intl.NumberFormat` as Hermes has it: ES2020 sign displays only, and no `formatToParts`. */
class HermesNumberFormat extends FullIcuNumberFormat {
  /** Refuses `signDisplay: "negative"`, as Hermes's option check does. */
  public constructor(locales?: string | string[], options?: Intl.NumberFormatOptions) {
    if (options?.signDisplay === "negative") {
      throw new RangeError("Invalid option value: negative");
    }
    super(locales, options);
    built.push(options?.signDisplay ?? "auto");
  }

  /** Unimplemented on Apple platforms. */
  public override formatToParts(): Intl.NumberFormatPart[] {
    throw new Error("formatToParts is unimplemented on Apple platforms");
  }
}

/** Runs `run` with Hermes's `Intl.NumberFormat`. Each test uses a locale of its own, so the cache never hides it. */
function onHermes<T>(run: () => T): T {
  vi.stubGlobal("Intl", { ...Intl, NumberFormat: HermesNumberFormat });
  try {
    return run();
  } finally {
    vi.unstubAllGlobals();
  }
}

/** A result's text, or `<none>`. */
function text(result: FormatResult): string {
  return formatResultText(result, "<none>");
}

afterEach(() => {
  built.length = 0;
});

describe("the number formatters on Hermes", () => {
  it("fall back to an ES2020 sign display, and still never write a negative zero", () => {
    const spec = NumberFormatSpecSchema.parse({ minimumFractionDigits: 2 });
    const [negative, zero, negativeZero, positive] = onHermes(() => [
      formatNumberValue(-1234.5, spec, "en-AU"),
      formatNumberValue(-0.001, spec, "en-AU"),
      formatNumberValue(-0, spec, "en-AU"),
      formatNumberValue(7, spec, "en-AU"),
    ]);

    expect(negative).toEqual({ kind: "formatted", text: "-1,234.50", tone: null, negative: true });
    expect(zero).toEqual({ kind: "formatted", text: "0.00", tone: null, negative: false });
    expect(negativeZero).toEqual({ kind: "formatted", text: "0.00", tone: null, negative: false });
    expect(text(positive)).toBe("7.00");
    expect(built).toContain("auto");
  });

  it("write every negative style without formatToParts", () => {
    const [parentheses, tone, money, percent] = onHermes(() => [
      formatNumberValue(-1234.5, NumberFormatSpecSchema.parse({ negative: "parentheses" }), "en-NZ"),
      formatNumberValue(-2, NumberFormatSpecSchema.parse({ negative: "tone" }), "en-NZ"),
      formatCurrencyValue(-123_450, "MYR", CurrencyFormatSpecSchema.parse({ negative: "parentheses" }), "en-NZ"),
      formatPercentageValue(-4.2, PercentageFormatSpecSchema.parse({ negative: "parentheses" }), "en-NZ"),
    ]);

    expect(text(parentheses)).toBe("(1,234.5)");
    expect(tone).toEqual({ kind: "formatted", text: "-2", tone: "danger", negative: true });
    expect(text(money)).toBe("(MYR 1,234.50)");
    expect(text(percent)).toBe("(4.2%)");
  });

  it("write a bigint as an exact decimal, which Hermes reads as a number", () => {
    const result = onHermes(() => formatNumberValue(-12n, NumberFormatSpecSchema.parse({}), "en-IE"));

    expect(result).toEqual({ kind: "formatted", text: "-12", tone: null, negative: true });
  });

  it("still refuse an option value that no engine accepts", () => {
    expect(() => onHermes(() => cachedNumberFormat("en-GB", { style: "currency", currency: "NOT-A-CODE" }))).toThrow(RangeError);
  });

  it("pass on an error that is not an option refusal", () => {
    vi.stubGlobal("Intl", {
      ...Intl,
      NumberFormat: class BrokenNumberFormat extends FullIcuNumberFormat {
        /** Fails as an engine without Intl data would. */
        public constructor() {
          super();
          throw new TypeError("Intl is not available");
        }
      },
    });
    try {
      expect(() => cachedNumberFormat("en-CA", { maximumFractionDigits: 3 })).toThrow(TypeError);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

/** Whether the parts contain a minus sign. */
function partsShowMinus(parts: readonly Intl.NumberFormatPart[]): boolean {
  return parts.some((part) => part.type === "minusSign");
}

/** The bidirectional marks some locales write beside a minus sign (Arabic writes U+061C before it). */
const BIDI_MARKS = /[\u061C\u200E\u200F]/gu;

/**
 * The parts-based algorithm the formatters used before the Hermes fallback: the oracle. One difference is intended: the
 * parentheses style drops the bidirectional mark that belonged to the minus sign, where the parts left it stranded.
 */
function partsOracle(value: number, input: NumberFormatInput, locale: string): string {
  const spec = NumberFormatSpecSchema.parse(input);
  const formatter = new FullIcuNumberFormat(locale, {
    minimumFractionDigits: spec.minimumFractionDigits,
    maximumFractionDigits: Math.max(spec.minimumFractionDigits, spec.maximumFractionDigits),
    useGrouping: spec.useGrouping,
    notation: spec.notation,
    signDisplay: spec.signDisplay === "auto" ? "negative" : "exceptZero",
  });
  const parts = formatter.formatToParts(value);
  const all = normalizeIntlSpace(parts.map((part) => part.value).join(""));
  if (!partsShowMinus(parts) || spec.negative !== "parentheses") {
    return all;
  }
  const unsigned = parts
    .filter((part) => part.type !== "minusSign")
    .map((part) => part.value)
    .join("");
  return `(${normalizeIntlSpace(unsigned).replace(BIDI_MARKS, "")})`;
}

const NEGATIVE_STYLES: readonly NegativeStyle[] = ["minus", "parentheses", "tone"];

describe("the number formatters on a full ICU", () => {
  it("write what the parts-based algorithm wrote, for any value and format", () => {
    fc.assert(
      fc.property(
        fc.double({ noNaN: true, noDefaultInfinity: true, min: -1e9, max: 1e9 }),
        fc.integer({ min: 0, max: 4 }),
        fc.constantFrom(...NEGATIVE_STYLES),
        fc.constantFrom<"auto" | "exceptZero">("auto", "exceptZero"),
        fc.constantFrom<"standard" | "compact">("standard", "compact"),
        fc.constantFrom("en-MY", "de-DE", "ar-EG", "fr-FR", "sv-SE"),
        (value, digits, negative, signDisplay, notation, locale) => {
          const input: NumberFormatInput = { maximumFractionDigits: digits, negative, signDisplay, notation };
          const result = formatNumberValue(value, NumberFormatSpecSchema.parse(input), locale);

          expect(text(result)).toBe(partsOracle(value, input, locale));
        },
      ),
    );
  });
});
