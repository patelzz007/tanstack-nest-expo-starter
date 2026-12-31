import { useOnline, useWaitingChanges } from "@repo/query/offline";
import { Alert } from "@repo/ui-native/components/alert";
import CloudOffIcon from "lucide-react-native/icons/cloud-off";
import CloudUploadIcon from "lucide-react-native/icons/cloud-upload";
import { type ReactElement, useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { countLabel } from "../../lib/count-label";

/** How long changes may be on their way before the banner mentions them. An ordinary one takes far less. */
export const SENDING_DELAY_MS = 1500;

/** Whether `value` has been true for some time without a break. */
function useStaysTrue(value: boolean, delayMs: number): boolean {
  const [hasStayed, setHasStayed] = useState(false);

  useEffect((): (() => void) | undefined => {
    if (!value) return undefined;

    const timer = setTimeout((): void => setHasStayed(true), delayMs);
    return (): void => {
      clearTimeout(timer);
      setHasStayed(false);
    };
  }, [value, delayMs]);

  return hasStayed;
}

/** What the banner says while offline. */
function offlineMessage(waiting: number): string {
  if (waiting === 0) return "You are offline. Changes you make are sent when you are back online.";

  return `You are offline. ${countLabel(waiting, "change")} will be sent when you are back online.`;
}

/**
 * Says, above every screen, that the phone is offline and how many changes wait for a connection. It also says so when
 * the phone is online and changes stay unsent, because then the server does not answer. Otherwise it is not there.
 */
export function OfflineBanner(): ReactElement | null {
  const { top } = useSafeAreaInsets();
  const isOnline = useOnline();
  const waiting = useWaitingChanges();
  const isStuck = useStaysTrue(waiting > 0, SENDING_DELAY_MS);
  const belowStatusBar = useMemo(() => ({ paddingTop: top }), [top]);
  if (isOnline && !isStuck) return null;

  return (
    <View className="bg-warning-soft" style={belowStatusBar} testID="offline-banner">
      {isOnline ? (
        <Alert tone="warning" variant="flush" icon={CloudUploadIcon} message={`Sending ${countLabel(waiting, "change")}…`} />
      ) : (
        <Alert tone="warning" variant="flush" icon={CloudOffIcon} message={offlineMessage(waiting)} />
      )}
    </View>
  );
}
