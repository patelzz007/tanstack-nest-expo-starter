// The note under each auth form while the demo gateway stands in for the API (D4): it says that nothing is real or
// sent, gives the one password, lists the accounts to try where the screen asks for one, and opens the link an email
// would have carried, since no email arrives. It renders nothing once a real API answers.
import { Alert } from "@repo/ui-native/components/alert";
import { Button } from "@repo/ui-native/components/button";
import { CodeText, MutedText } from "@repo/ui-native/components/text";
import FlaskConicalIcon from "lucide-react-native/icons/flask-conical";
import type { ReactElement } from "react";
import { View } from "react-native";

import { useAuthDemo } from "../application/auth-queries";
import type { AuthDemo } from "../application/auth-runtime";

export interface DemoNoteProps {
  /** What to type here, from the demo's values: the accounts on sign-in, the codes on two-factor. */
  readonly hint?: "accounts" | "codes" | undefined;
  /** Opens the link an email would hold, which the screen builds with `demo.linkToken`. */
  readonly onOpenLink?: ((demo: AuthDemo) => void) | undefined;
}

/** The demo note, or nothing outside the demo. */
export function DemoNote({ hint, onOpenLink }: DemoNoteProps): ReactElement | null {
  const demo = useAuthDemo();
  if (demo === null) return null;

  return (
    <Alert
      tone="info"
      icon={FlaskConicalIcon}
      title="Demo"
      message={`Nothing here is real and no email is sent. Every account's password is ${demo.password}.`}
      content={<DemoHint demo={demo} hint={hint} />}
      testID="demo-note"
    >
      {onOpenLink === undefined ? undefined : (
        <Button label="Open the link" variant="outline" size="sm" onPress={(): void => onOpenLink(demo)} />
      )}
    </Alert>
  );
}

/** The lines that say what to type on this screen. */
function DemoHint({ demo, hint }: { readonly demo: AuthDemo; readonly hint: DemoNoteProps["hint"] }): ReactElement | null {
  if (hint === "codes") {
    return (
      <MutedText>
        The code is <CodeText>{demo.twoFactorCode}</CodeText>, and the backup code <CodeText>{demo.backupCode}</CodeText>.
      </MutedText>
    );
  }
  if (hint === "accounts") {
    return (
      <View className="gap-1">
        {demo.scenarios.map(({ email, result }): ReactElement => (
          <MutedText key={email}>
            <CodeText>{email}</CodeText>
            {`: ${result}`}
          </MutedText>
        ))}
      </View>
    );
  }
  return null;
}
