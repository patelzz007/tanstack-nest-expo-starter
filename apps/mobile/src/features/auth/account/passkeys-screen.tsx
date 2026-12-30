// Passkeys, at /account/passkeys: the ones the account has, newest first, with a way to add one and to remove each.
// Removing asks first, because a passkey that is gone cannot sign in again.
import type { Passkey } from "@repo/contracts";
import { Alert } from "@repo/ui-native/components/alert";
import { AlertDialog } from "@repo/ui-native/components/alert-dialog";
import { Button } from "@repo/ui-native/components/button";
import { Card } from "@repo/ui-native/components/card";
import { EmptyState, LoadingState } from "@repo/ui-native/components/empty";
import { BodyText, MutedText } from "@repo/ui-native/components/text";
import FingerprintIcon from "lucide-react-native/icons/fingerprint-pattern";
import PlusIcon from "lucide-react-native/icons/plus";
import { type ReactElement, useCallback, useState } from "react";
import { View } from "react-native";

import { Screen } from "../../../components/screen";
import { ScreenTitle } from "../../../components/screen-title";
import { ACCOUNT_PATHS } from "../application/access";
import { useAccountCommands } from "../application/account-commands";
import { usePasskeys } from "../application/auth-queries";
import { DemoBanner } from "../forms/demo-banner";
import { useAccountResult } from "./use-account-result";

const DATE_FORMAT = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" });

/** "Added 3 Jan 2027 · last used 5 Jan 2027", or "never used". */
function passkeyDetail({ createdAt, lastUsedAt }: Passkey): string {
  const used = lastUsedAt === undefined ? "never used" : `last used ${DATE_FORMAT.format(lastUsedAt)}`;
  return `Added ${DATE_FORMAT.format(createdAt)} · ${used}`;
}

/** One passkey, with its Remove button. */
function PasskeyRow({
  passkey,
  onRemove,
}: {
  readonly passkey: Passkey;
  readonly onRemove: (passkey: Passkey) => void;
}): ReactElement {
  return (
    <View className="flex-row items-center gap-3 py-3" testID={`passkey-${passkey.id}`}>
      <View className="flex-1 gap-0.5">
        <BodyText>{passkey.name}</BodyText>
        <MutedText>{passkeyDetail(passkey)}</MutedText>
      </View>
      <Button
        label="Remove"
        accessibilityLabel={`Remove ${passkey.name}`}
        variant="outline"
        size="sm"
        onPress={(): void => onRemove(passkey)}
      />
    </View>
  );
}

/** The passkeys screen. */
export function PasskeysScreen(): ReactElement {
  const { snapshot, reload } = usePasskeys();
  const { addPasskey, removePasskey } = useAccountCommands();
  const report = useAccountResult();
  const [isAdding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Passkey | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);

  const add = useCallback(async (): Promise<void> => {
    setAdding(true);
    const result = await addPasskey();
    setAdding(false);
    report(result, { onDone: reload });
  }, [addPasskey, reload, report]);

  const remove = useCallback(
    async (passkey: Passkey): Promise<void> => {
      setIsRemoving(true);
      const result = await removePasskey(passkey.id);
      setIsRemoving(false);
      setRemoving(null);
      report(result, { onDone: reload });
    },
    [reload, removePasskey, report],
  );

  return (
    <Screen testID="passkeys">
      <ScreenTitle title="Passkeys" parent={ACCOUNT_PATHS.profile} />
      <DemoBanner />
      <BodyText>A passkey signs you in with your fingerprint, face or screen lock, with no password to type or steal.</BodyText>
      <Button label="Add a passkey" icon={PlusIcon} loading={isAdding} onPress={(): void => void add()} />
      {snapshot.status === "loading" ? <LoadingState label="Loading your passkeys…" /> : null}
      {snapshot.status === "failed" ? (
        <Alert tone="error" message={snapshot.message}>
          <Button label="Try again" variant="outline" size="sm" onPress={reload} className="self-start" />
        </Alert>
      ) : null}
      {snapshot.status === "ready" && snapshot.passkeys.length === 0 ? (
        <EmptyState icon={FingerprintIcon} title="No passkeys yet" message="Add one to sign in without your password." />
      ) : null}
      {snapshot.status === "ready" && snapshot.passkeys.length > 0 ? (
        <Card title="Your passkeys" testID="passkey-list">
          {snapshot.passkeys.map((passkey: Passkey) => (
            <PasskeyRow key={passkey.id} passkey={passkey} onRemove={setRemoving} />
          ))}
        </Card>
      ) : null}
      {removing === null ? null : (
        <AlertDialog
          visible
          title="Remove this passkey?"
          description={`"${removing.name}" will no longer sign you in. You can add a passkey again later.`}
          confirmLabel="Remove passkey"
          cancelLabel="Keep it"
          destructive
          pending={isRemoving}
          onConfirm={(): void => void remove(removing)}
          onCancel={(): void => setRemoving(null)}
          testID="remove-passkey-dialog"
        />
      )}
    </Screen>
  );
}
