// The biometric unlock setting on the account screen. It turns on only after the fingerprint or face matched once, so
// it is never on for a sensor that does not work for the person; while off, it is disabled, with the reason, on a
// phone that cannot do it.
import { ListGroup } from "@repo/ui-native/components/list-group";
import { Switch } from "@repo/ui-native/components/switch";
import { type ReactElement, useCallback, useState } from "react";

import { useToast } from "../../../providers/toast";
import { type BiometricAvailability, useBiometricAvailability, useUnlock } from "../application/auth-queries";
import { ENABLE_MESSAGES, UNLOCK_LABELS, UNLOCK_MESSAGES, useUnlockCommands } from "../application/unlock-commands";

/** What the switch is called, and the line under it, for what the phone can do. */
function describe(availability: BiometricAvailability | null): { readonly label: string; readonly description: string } {
  if (availability?.kind === "available") {
    return { label: UNLOCK_LABELS[availability.biometric], description: "Asked for once each time the app opens your account." };
  }
  const label = "Unlock with your fingerprint or face";
  if (availability === null) return { label, description: "Checking what this phone can do…" };
  if (availability.kind === "notEnrolled") return { label, description: UNLOCK_MESSAGES.notAvailable };
  return { label, description: "This phone cannot unlock with a fingerprint or face." };
}

/** The setting, in a group of its own. */
export function UnlockSetting(): ReactElement {
  const availability = useBiometricAvailability();
  const { setting } = useUnlock();
  const { turnOn, turnOff } = useUnlockCommands();
  const toast = useToast();
  const [isSaving, setSaving] = useState(false);
  const { label, description } = describe(availability);

  const change = useCallback(
    async (checked: boolean): Promise<void> => {
      setSaving(true);
      if (checked) {
        const outcome = await turnOn();
        if (outcome === "success") toast.success("Unlock is on. The app asks for it when it opens your account.");
        else toast.error(ENABLE_MESSAGES[outcome]);
      } else {
        await turnOff();
        toast.info("Unlock is off.");
      }
      setSaving(false);
    },
    [toast, turnOff, turnOn],
  );

  return (
    <ListGroup title="This phone" testID="unlock-setting">
      <Switch
        label={label}
        description={description}
        checked={setting === "on"}
        onChange={(checked: boolean): void => void change(checked)}
        // A setting that is on can always be turned off, even after the phone lost its fingerprints.
        disabled={setting !== "on" && availability?.kind !== "available"}
        loading={isSaving}
        className="px-4"
        testID="unlock-switch"
      />
    </ListGroup>
  );
}
