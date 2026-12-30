// What the auth screens show that needs no gateway: every message of the feature, the sign-in providers with their
// logos, and the password meter's reading. All come from @repo/auth, so the phone shows what web and admin show; the
// screens take them from here, as they take everything else of the feature.
import { passwordStrength } from "@repo/auth";

export {
  AUTH_MESSAGES,
  AUTH_PROVIDERS,
  type AuthProviderInfo,
  type PasswordStrength,
  type PasswordStrengthLevel,
  passwordStrength,
} from "@repo/auth";

/** The password meter's reading, in the shape the phone kit's `PasswordStrengthMeter` takes. */
export interface PasswordMeterReading {
  /** How many rules are met, 0 to 4. */
  readonly score: number;
  readonly label: string;
  /** 0 to 100; at 0 the meter shows nothing. */
  readonly percent: number;
  /** One line per rule, in the checklist's order. */
  readonly criteria: readonly { readonly label: string; readonly met: boolean }[];
}

/** The meter under a new password as it is typed. It guides; only the schema decides what is accepted. */
export function passwordMeter(password: string): PasswordMeterReading {
  const { label, percent, checks } = passwordStrength(password);
  return {
    score: checks.filter(({ isMet }): boolean => isMet).length,
    label,
    percent,
    criteria: checks.map(({ label: rule, isMet }) => ({ label: rule, met: isMet })),
  };
}
