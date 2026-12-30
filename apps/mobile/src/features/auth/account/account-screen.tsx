// The account screen, at /account: the profile, the ways into the security screens, biometric unlock, signing out,
// and deleting the account. Signing out or deleting ends the session, and the account guard then sends the person to
// sign in.
import { DeleteAccountSchema } from "@repo/contracts";
import { AlertDialog } from "@repo/ui-native/components/alert-dialog";
import { Button } from "@repo/ui-native/components/button";
import { Card } from "@repo/ui-native/components/card";
import { ListGroup } from "@repo/ui-native/components/list-group";
import { ListRow } from "@repo/ui-native/components/list-row";
import { TextField } from "@repo/ui-native/components/text-field";
import { useRouter } from "expo-router";
import KeyRoundIcon from "lucide-react-native/icons/key-round";
import LogOutIcon from "lucide-react-native/icons/log-out";
import ScanFaceIcon from "lucide-react-native/icons/scan-face";
import ShieldCheckIcon from "lucide-react-native/icons/shield-check";
import { type ReactElement, useCallback, useRef, useState } from "react";
import { View } from "react-native";

import { FormScreen } from "../../../components/screen";
import { ScreenTitle } from "../../../components/screen-title";
import { ACCOUNT_PATHS, HOME_PATH } from "../application/access";
import { useAccountCommands } from "../application/account-commands";
import { DemoBanner } from "../forms/demo-banner";
import type { SubmitError } from "../forms/form-feedback";
import { ProfileForm } from "./profile-form";
import { useSignedInSession } from "./signed-in-session";
import { UnlockSetting } from "./unlock-setting";
import { useAccountResult } from "./use-account-result";

/** The rows that open the security screens. */
function SecurityRows(): ReactElement {
  const router = useRouter();
  const { user } = useSignedInSession();

  return (
    <ListGroup title="Security" testID="security">
      <ListRow
        label="Password"
        description="Change the password you sign in with."
        icon={KeyRoundIcon}
        onPress={(): void => router.push(ACCOUNT_PATHS.password)}
      />
      <ListRow
        label="Two-factor authentication"
        value={user.twoFactorEnabled ? "On" : "Off"}
        icon={ShieldCheckIcon}
        onPress={(): void => router.push(ACCOUNT_PATHS.twoFactor)}
      />
      <ListRow
        label="Passkeys"
        description="Sign in with your fingerprint, face or screen lock."
        icon={ScanFaceIcon}
        onPress={(): void => router.push(ACCOUNT_PATHS.passkeys)}
      />
    </ListGroup>
  );
}

/** Signing out of this phone, or of every device after a question. */
function SignOutCard(): ReactElement {
  const { signOut, signOutEverywhere } = useAccountCommands();
  const report = useAccountResult();
  const [isSigningOut, setSigningOut] = useState(false);
  const [isAsking, setAsking] = useState(false);
  const [isEnding, setEnding] = useState(false);

  const signOutHere = useCallback(async (): Promise<void> => {
    setSigningOut(true);
    report(await signOut(), {});
  }, [report, signOut]);

  const signOutAll = useCallback(async (): Promise<void> => {
    setEnding(true);
    report(await signOutEverywhere(), {});
  }, [report, signOutEverywhere]);

  return (
    <Card title="Sign out" description="Signing out everywhere also ends the sessions in your browsers and on other phones.">
      <View className="gap-3">
        <Button
          label="Sign out"
          icon={LogOutIcon}
          variant="outline"
          loading={isSigningOut}
          onPress={(): void => void signOutHere()}
        />
        <Button label="Sign out everywhere" variant="outline" onPress={(): void => setAsking(true)} />
      </View>
      <AlertDialog
        visible={isAsking}
        title="Sign out on every device?"
        description="You will need to sign in again everywhere, on this phone too."
        confirmLabel="Sign out everywhere"
        cancelLabel="Cancel"
        pending={isEnding}
        onConfirm={(): void => void signOutAll()}
        onCancel={(): void => setAsking(false)}
        testID="sign-out-everywhere-dialog"
      />
    </Card>
  );
}

/** Deleting the account, after the password is typed again and checked against its schema, as every form is. */
function DeleteAccountCard(): ReactElement {
  const { deleteAccount } = useAccountCommands();
  const report = useAccountResult();
  const [isAsking, setAsking] = useState(false);
  const [password, setPassword] = useState("");
  const [isDeleting, setDeleting] = useState(false);
  const [error, setError] = useState<SubmitError | undefined>(undefined);

  const close = useCallback((): void => {
    setAsking(false);
    setPassword("");
    setError(undefined);
  }, []);

  // Set at once, unlike `isDeleting`, so that a second tap before the next render sends nothing.
  const isSending = useRef(false);

  const confirm = useCallback(async (): Promise<void> => {
    if (isSending.current) return;
    const parsed = DeleteAccountSchema.safeParse({ password });
    if (!parsed.success) {
      setError({ field: "password", message: parsed.error.issues.map(({ message }): string => message).join(" ") });
      return;
    }
    isSending.current = true;
    setDeleting(true);
    setError(undefined);
    const result = await deleteAccount(parsed.data);
    isSending.current = false;
    setDeleting(false);
    report(result, { onError: setError });
  }, [deleteAccount, password, report]);

  return (
    <Card title="Delete account" description="This deletes your account and everything in it. It cannot be undone.">
      <Button label="Delete account" variant="destructive" onPress={(): void => setAsking(true)} className="self-start" />
      <AlertDialog
        visible={isAsking}
        title="Delete your account?"
        description="Type your password to confirm. Your account and everything in it are deleted at once."
        confirmLabel="Delete account"
        cancelLabel="Keep my account"
        destructive
        pending={isDeleting}
        confirmDisabled={password.length === 0}
        error={error?.field === undefined ? error?.message : undefined}
        onConfirm={(): void => void confirm()}
        onCancel={close}
        testID="delete-account-dialog"
      >
        <TextField
          label="Password"
          value={password}
          onChange={(next: string): void => {
            setPassword(next);
            setError(undefined);
          }}
          error={error?.field === undefined ? undefined : error.message}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="done"
          // The keyboard's key confirms too, as a form's does; the guard above keeps it to one request.
          onSubmitEditing={(): void => void confirm()}
          testID="delete-account-password"
        />
      </AlertDialog>
    </Card>
  );
}

/** The account screen. */
export function AccountScreen(): ReactElement {
  return (
    <FormScreen testID="account">
      <ScreenTitle title="Account" parent={HOME_PATH} />
      <DemoBanner />
      <ProfileForm />
      <SecurityRows />
      <UnlockSetting />
      <SignOutCard />
      <DeleteAccountCard />
    </FormScreen>
  );
}
