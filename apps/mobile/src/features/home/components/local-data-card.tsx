import { useApiClient } from "@repo/query";
import { useWaitingChanges } from "@repo/query/offline";
import { AlertDialog } from "@repo/ui-native/components/alert-dialog";
import { Button } from "@repo/ui-native/components/button";
import { MutedText, Subheading } from "@repo/ui-native/components/text";
import { type ReactElement, useCallback, useState } from "react";
import { View } from "react-native";

import { countLabel } from "../../../lib/count-label";
import { useToast } from "../../../providers/toast";

const RELOAD_NOTE = "What is on the server stays there and is loaded again.";

/**
 * Removes everything the app keeps on the phone, which is what signing out will do once there are accounts. Waiting
 * changes exist nowhere else, so the question says how many would be lost.
 */
export function LocalDataCard({ onCleared }: { readonly onCleared: () => void }): ReactElement {
  const client = useApiClient();
  const waiting = useWaitingChanges();
  const toast = useToast();
  const [isAsking, setIsAsking] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ask = useCallback((): void => {
    setError(null);
    setIsAsking(true);
  }, []);
  const cancel = useCallback((): void => setIsAsking(false), []);
  const clear = useCallback(async (): Promise<void> => {
    setIsClearing(true);
    try {
      await client.clear();
      setIsAsking(false);
      toast.success("The data on this phone was cleared.");
      onCleared();
    } catch {
      setError("The phone's storage could not be cleared. Try again.");
    }
    setIsClearing(false);
  }, [client, onCleared, toast]);
  const confirm = useCallback((): void => void clear(), [clear]);

  return (
    <View className="rounded-card gap-3 border border-border bg-card p-4">
      <Subheading>Data on this phone</Subheading>
      <MutedText>Todos you have opened stay on this phone for 14 days, so that you can use them offline.</MutedText>
      <Button label="Clear local data" variant="outline" size="sm" onPress={ask} className="self-start" />
      <AlertDialog
        visible={isAsking}
        title={waiting === 0 ? "Clear the data on this phone?" : `Lose ${countLabel(waiting, "unsent change")}?`}
        description={
          waiting === 0
            ? RELOAD_NOTE
            : `You made ${countLabel(waiting, "change")} that the server has not received. Clearing deletes what was not sent. ${RELOAD_NOTE}`
        }
        confirmLabel="Clear local data"
        cancelLabel="Keep my data"
        destructive
        pending={isClearing}
        error={error}
        onConfirm={confirm}
        onCancel={cancel}
        testID="clear-data-dialog"
      />
    </View>
  );
}
