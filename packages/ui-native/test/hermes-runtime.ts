// A Hermes-like runtime for Jest, which runs on Node: the array methods Hermes lacks (`toSorted`, `toReversed`,
// `toSpliced`) are taken away, and `Intl` is cut down to what Hermes implements (Collator, DateTimeFormat and a
// NumberFormat that refuses ES2023's `signDisplay: "negative"` and has no `formatToParts`, as on iOS). A test runs the
// shared data grid domain inside it to prove the phone can (packages/ui/docs/data-grid/NATIVE-COMPATIBILITY.md).
// The app's tests use it too (apps/mobile), as they use this folder's Uniwind mock.

/** The array methods Hermes does not implement. */
const MISSING_ARRAY_METHODS: readonly string[] = ["toSorted", "toReversed", "toSpliced"];

const FullIcuNumberFormat = Intl.NumberFormat;

/** `Intl.NumberFormat` as Hermes has it on iOS. */
class HermesNumberFormat extends FullIcuNumberFormat {
  /** Refuses `signDisplay: "negative"`, as Hermes's ES2020 option check does. */
  public constructor(locales?: string | string[], options?: Intl.NumberFormatOptions) {
    if (options?.signDisplay === "negative") {
      throw new RangeError("Invalid option value: negative");
    }
    super(locales, options);
  }

  /** Unimplemented on Apple platforms. */
  public override formatToParts(): Intl.NumberFormatPart[] {
    throw new Error("formatToParts is unimplemented on Apple platforms");
  }
}

/** The `Intl` services Hermes implements. */
const HERMES_INTL = {
  Collator: Intl.Collator,
  DateTimeFormat: Intl.DateTimeFormat,
  NumberFormat: HermesNumberFormat,
  getCanonicalLocales: Intl.getCanonicalLocales,
};

/** Runs `run` with Hermes's gaps in place, and puts Node's runtime back afterwards, even when `run` throws. */
export function withHermesRuntime<TResult>(run: () => TResult): TResult {
  const saved = MISSING_ARRAY_METHODS.map((name) => ({
    name,
    descriptor: Object.getOwnPropertyDescriptor(Array.prototype, name),
  }));
  const intl = Object.getOwnPropertyDescriptor(globalThis, "Intl");
  for (const { name } of saved) {
    Reflect.deleteProperty(Array.prototype, name);
  }
  Object.defineProperty(globalThis, "Intl", { value: HERMES_INTL, configurable: true, writable: true });
  try {
    return run();
  } finally {
    for (const { name, descriptor } of saved) {
      if (descriptor !== undefined) {
        Reflect.defineProperty(Array.prototype, name, descriptor);
      }
    }
    if (intl !== undefined) {
      Object.defineProperty(globalThis, "Intl", intl);
    }
  }
}

/** Whether the runtime has a DOM: Hermes has none, and neither has React Native's Jest environment. */
export function hasDom(): boolean {
  return Reflect.has(globalThis, "document") || Reflect.has(globalThis, "HTMLElement");
}
