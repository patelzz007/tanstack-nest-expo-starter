// What goes under a new password on the phone: the four rules the API checks, shown as a checklist from the first
// render so that nobody has to guess them, and the kit's strength meter under them once something is typed. Screen
// readers hear each rule as "Done:" or "Not yet:", in the words web uses. The kit's meter renders nothing while the
// password is empty, so the checklist is drawn here and the meter is given none of its own.
import { Icon } from "@repo/ui-native/components/icon";
import { PasswordStrengthMeter } from "@repo/ui-native/components/password-strength-meter";
import CircleIcon from "lucide-react-native/icons/circle";
import CircleCheckBigIcon from "lucide-react-native/icons/circle-check-big";
import type { ReactElement } from "react";
import { Text, View } from "react-native";

import { passwordMeter } from "../application/auth-display";

/** What screen readers say before a rule, as on web (`NEW_PASSWORD_FIELD_COPY`). */
export const RULE_MET = "Done:";
export const RULE_UNMET = "Not yet:";

export interface PasswordRulesProps {
  /** What is typed, which the rules and the meter measure. */
  readonly password: string;
  /** The meter's heading. "Password strength" by default. */
  readonly title?: string | undefined;
  readonly testID?: string | undefined;
}

/** The rules of a new password, met or not yet, and its strength once something is typed. */
export function PasswordRules({ password, title = "Password strength", testID }: PasswordRulesProps): ReactElement {
  const { criteria, ...meter } = passwordMeter(password);
  return (
    <View className="gap-2" testID={testID}>
      <View className="gap-1">
        {criteria.map(({ label, met }): ReactElement => (
          <View
            key={label}
            accessible
            accessibilityLabel={`${met ? RULE_MET : RULE_UNMET} ${label}`}
            className="flex-row items-center gap-1.5"
          >
            <Icon
              icon={met ? CircleCheckBigIcon : CircleIcon}
              size="sm"
              colorClassName={met ? "accent-success-foreground" : "accent-muted-foreground"}
            />
            <Text className={`text-caption min-w-0 shrink font-sans ${met ? "text-foreground" : "text-muted-foreground"}`}>
              {label}
            </Text>
          </View>
        ))}
      </View>
      <PasswordStrengthMeter title={title} {...meter} />
    </View>
  );
}
