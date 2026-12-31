/**
 * One broken boundary, told so that a developer can fix it without reading the checker: where, what, which rule, why
 * the rule exists and what to do instead (rule 60 §20.2).
 */
export interface Violation {
  /** The file, relative to the repository's root. */
  readonly file: string;
  /** What is wrong, naming the import or declaration. */
  readonly problem: string;
  /** The check and the section of the rule it enforces. */
  readonly rule: string;
  readonly why: string;
  readonly instead: string;
}

/** The lines that tell one violation. */
export function explain({ file, problem, rule, why, instead }: Violation): string[] {
  return [`✗ ${file}: ${problem}`, `  Rule: ${rule}`, `  Why: ${why}`, `  Instead: ${instead}`];
}
