// What the auth screens show that needs no gateway: every message of the feature, the sign-in providers with their
// logos, and the password meter's reading. All come from @repo/auth, so the phone shows what web and admin show; the
// screens take them from here, as they take everything else of the feature.
import { type PasswordStrengthLevel, passwordStrength } from "@repo/auth";

export {
  AUTH_MESSAGES,
  AUTH_PROVIDERS,
  type AuthProviderInfo,
  type PasswordStrength,
  type PasswordStrengthLevel,
  passwordStrength,
} from "@repo/auth";

/**
 * The kit's 0–4 score for each level, as on web: the kit picks the colour from the score, so the colour follows the
 * label (weak red, fair yellow, good blue, strong green) rather than the count of rules met.
 */
const SCORES: Readonly<Record<PasswordStrengthLevel, number>> = { weak: 1, fair: 2, good: 3, strong: 4 };

/** The password meter's reading, in the shape the phone kit's `PasswordStrengthMeter` takes. */
export interface PasswordMeterReading {
  /** The level as the kit's 1–4 score. */
  readonly score: number;
  readonly label: string;
  /** 0 to 100; at 0 the meter shows nothing. */
  readonly percent: number;
  /** One line per rule, in the checklist's order. */
  readonly criteria: readonly { readonly label: string; readonly met: boolean }[];
}

/** The meter under a new password as it is typed. It guides; only the schema decides what is accepted. */
export function passwordMeter(password: string): PasswordMeterReading {
  const { level, label, percent, checks } = passwordStrength(password);
  return {
    score: SCORES[level],
    label,
    percent,
    criteria: checks.map(({ label: rule, isMet }) => ({ label: rule, met: isMet })),
  };
}
