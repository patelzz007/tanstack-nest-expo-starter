// Accessibility checks for the web form kit's tests: axe-core over the rendered DOM, failing on what it rates serious or
// critical (what blocks someone using a screen reader or a keyboard). The same helper as packages/ui's, which a test here
// cannot import. Two rules are off because jsdom cannot answer them: `color-contrast` (no layout or computed colours;
// contrast is checked in the browser) and `region` (a page-level rule, and a form is not a page).
import axe from "axe-core";

const FAILING_IMPACTS: ReadonlySet<string> = new Set(["serious", "critical"]);

const JSDOM_DISABLED_RULES: Readonly<Record<string, { readonly enabled: false }>> = {
  "color-contrast": { enabled: false },
  region: { enabled: false },
};

/** One problem axe found, small enough to read in a failing test's diff. */
export interface AccessibilityViolation {
  readonly rule: string;
  readonly impact: string;
  readonly help: string;
  /** The elements at fault, as HTML. */
  readonly html: readonly string[];
}

/** The serious and critical accessibility problems in `container`; an empty list means none. */
export async function accessibilityViolations(container: Element): Promise<readonly AccessibilityViolation[]> {
  const results = await axe.run(container, { rules: JSDOM_DISABLED_RULES, resultTypes: ["violations"] });
  return results.violations.flatMap((violation): AccessibilityViolation[] => {
    const { impact } = violation;
    if (impact === undefined || impact === null || !FAILING_IMPACTS.has(impact)) return [];
    return [{ rule: violation.id, impact, help: violation.help, html: violation.nodes.map((node) => node.html) }];
  });
}
