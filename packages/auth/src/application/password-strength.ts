import { checkPassword, PASSWORD_RULES, type PasswordCheck } from "@repo/contracts";
import { z } from "zod";

/** How strong a new password looks, from the rules it meets and its length. */
export const PasswordStrengthLevelSchema = z.enum(["weak", "fair", "good", "strong"]);
export type PasswordStrengthLevel = z.infer<typeof PasswordStrengthLevelSchema>;

/** What the strength meter under a new password shows. */
export interface PasswordStrength {
  readonly level: PasswordStrengthLevel;
  /** The level as the meter's badge reads it. */
  readonly label: string;
  /** How full the meter is, 0 to 100. */
  readonly percent: number;
  /** One line per rule, in the checklist's order. */
  readonly checks: PasswordCheck[];
}

/** At least this many characters, with every rule met, is strong rather than good. */
export const STRONG_PASSWORD_LENGTH = 20;
const PERCENT_PER_RULE = 20;
const FULL = 100;

const LABELS: Readonly<Record<PasswordStrengthLevel, string>> = {
  weak: "Weak",
  fair: "Fair",
  good: "Good",
  strong: "Strong",
};

/** Two rules met make a password fair rather than weak. */
const FAIR_RULES = 2;

/** The level for a number of rules met, out of all of them. */
function levelFor(rulesMet: number, isLong: boolean): PasswordStrengthLevel {
  if (rulesMet === PASSWORD_RULES.length) return isLong ? "strong" : "good";
  return rulesMet >= FAIR_RULES ? "fair" : "weak";
}

/**
 * The strength of a password as it is typed. Each rule met adds 20%; all four make it good (80%), and all four with at
 * least 20 characters strong (100%). It guides; only `PasswordSchema` decides what is accepted.
 */
export function passwordStrength(password: string): PasswordStrength {
  const checks = checkPassword(password);
  const rulesMet = checks.filter(({ isMet }) => isMet).length;
  const isLong = [...password].length >= STRONG_PASSWORD_LENGTH;
  const level = levelFor(rulesMet, isLong);

  return { level, label: LABELS[level], percent: level === "strong" ? FULL : rulesMet * PERCENT_PER_RULE, checks };
}
