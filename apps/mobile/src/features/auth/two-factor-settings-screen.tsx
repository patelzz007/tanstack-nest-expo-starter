// Two-factor authentication, at /account/two-factor. Off: set it up by scanning a QR code (or typing the secret) into
// an authenticator app and entering its first code. On: turn it off with a current code, or replace the backup codes.
// Backup codes are shown once, right after they are made, with a way to copy them.
import type { BackupCodes, TwoFactorSetup } from "@repo/contracts";
import { Alert } from "@repo/ui-native/components/alert";
import { Badge } from "@repo/ui-native/components/badge";
import { Button } from "@repo/ui-native/components/button";
import { Card } from "@repo/ui-native/components/card";
import { QrCode } from "@repo/ui-native/components/qr-code";
import { BodyText, CodeText, MutedText } from "@repo/ui-native/components/text";
import { type ReactElement, useCallback, useState } from "react";
import { View } from "react-native";

import { FormScreen } from "../../components/layouts/screen";
import { ScreenTitle } from "../../components/layouts/screen-title";
import { ACCOUNT_PATHS } from "./application/access";
import { type AccountResult, useAccountCommands } from "./application/account-commands";
import { checkCode, CodeField } from "./components/code-field";
import { CopyButton } from "./components/copy-button";
import { useSignedInSession } from "./components/signed-in-session";
import { useAccountResult } from "./hooks/use-account-result";
import type { SubmitError } from "./hooks/use-form-feedback";

/** What the screen shows besides the status: nothing more, a setup in progress, or backup codes just made. */
type Stage =
  | { readonly kind: "idle" }
  | { readonly kind: "setup"; readonly setup: TwoFactorSetup }
  | { readonly kind: "codes"; readonly codes: BackupCodes };

const IDLE: Stage = { kind: "idle" };

/** A code typed into one of the screen's forms, the message beside it, and whether it is being sent. */
interface CodeEntry {
  readonly code: string;
  readonly error: string | undefined;
  readonly isSending: boolean;
  readonly formError: string | undefined;
  readonly setCode: (code: string) => void;
  /** Checks the code, sends it with `command`, and reports what came back. */
  readonly send: <TValue>(
    code: string,
    command: (code: { readonly code: string }) => Promise<AccountResult<TValue>>,
    onDone: (value: TValue) => void,
  ) => Promise<void>;
}

/** The state of one code form. */
function useCodeEntry(): CodeEntry {
  const report = useAccountResult();
  const [code, setTyped] = useState("");
  const [error, setError] = useState<SubmitError | undefined>(undefined);
  const [isSending, setSending] = useState(false);

  const setCode = useCallback((next: string): void => {
    setTyped(next);
    setError(undefined);
  }, []);

  const send = useCallback(
    async <TValue,>(
      typed: string,
      command: (input: { readonly code: string }) => Promise<AccountResult<TValue>>,
      onDone: (value: TValue) => void,
    ): Promise<void> => {
      const checked = checkCode(typed);
      if (checked.kind === "invalid") {
        setError({ message: checked.message, field: "code" });
        return;
      }
      setSending(true);
      const result = await command(checked.input);
      setSending(false);
      report(result, {
        onDone: (value: TValue): void => {
          setTyped("");
          onDone(value);
        },
        onError: setError,
      });
    },
    [report],
  );

  return {
    code,
    error: error?.field === undefined ? undefined : error.message,
    formError: error !== undefined && error.field === undefined ? error.message : undefined,
    isSending,
    setCode,
    send,
  };
}

/** The backup codes, once, with the way to copy them. */
function BackupCodesCard({ codes, onDone }: { readonly codes: BackupCodes; readonly onDone: () => void }): ReactElement {
  return (
    <Card
      title="Your backup codes"
      description="Each code signs you in once when your authenticator app is not at hand. Keep them somewhere safe: they are not shown again."
      testID="backup-codes"
    >
      <View className="gap-4">
        <View className="flex-row flex-wrap gap-2">
          {codes.map((code: string) => (
            <CodeText key={code} selectable className="w-[45%]">
              {code}
            </CodeText>
          ))}
        </View>
        <CopyButton label="Copy codes" text={codes.join("\n")} copiedMessage="Backup codes copied." testID="copy-backup-codes" />
        <Button label="I have saved them" onPress={onDone} />
      </View>
    </Card>
  );
}

/** Setting it up: the QR code and secret, then the first code. */
function SetupCard({
  setup,
  onEnabled,
}: {
  readonly setup: TwoFactorSetup;
  readonly onEnabled: (codes: BackupCodes) => void;
}): ReactElement {
  const { confirmTwoFactorSetup } = useAccountCommands();
  const entry = useCodeEntry();
  const confirm = useCallback(
    (code: string): void => void entry.send(code, confirmTwoFactorSetup, ({ backupCodes }): void => onEnabled(backupCodes)),
    [confirmTwoFactorSetup, entry, onEnabled],
  );

  return (
    <Card
      title="Set up your authenticator app"
      description="Scan the QR code with an app such as 1Password, Authy or Google Authenticator."
      testID="two-factor-setup"
    >
      <View className="gap-4">
        <QrCode value={setup.otpauthUri} label="QR code for your authenticator app" className="self-center" />
        <View className="gap-2">
          <MutedText>Cannot scan it? Enter this key in the app instead.</MutedText>
          <CodeText selectable testID="two-factor-secret">
            {setup.secret}
          </CodeText>
          <CopyButton label="Copy key" text={setup.secret} copiedMessage="Key copied." />
        </View>
        {entry.formError === undefined ? null : <Alert tone="error" message={entry.formError} />}
        <CodeField
          label="Code from the app"
          value={entry.code}
          onChange={entry.setCode}
          onComplete={confirm}
          error={entry.error}
          loading={entry.isSending}
          testID="two-factor-setup-code"
        />
        <Button label="Turn on" loading={entry.isSending} onPress={(): void => confirm(entry.code)} />
      </View>
    </Card>
  );
}

/** While it is on: turning it off with a current code, and new backup codes. */
function EnabledCard({ onNewCodes }: { readonly onNewCodes: (codes: BackupCodes) => void }): ReactElement {
  const { disableTwoFactor, regenerateBackupCodes } = useAccountCommands();
  const report = useAccountResult();
  const entry = useCodeEntry();
  const [isRegenerating, setRegenerating] = useState(false);
  const turnOff = useCallback(
    (code: string): void => void entry.send(code, disableTwoFactor, (): void => undefined),
    [disableTwoFactor, entry],
  );
  const regenerate = useCallback(async (): Promise<void> => {
    setRegenerating(true);
    const result = await regenerateBackupCodes();
    setRegenerating(false);
    report(result, { onDone: onNewCodes });
  }, [onNewCodes, regenerateBackupCodes, report]);

  return (
    <View className="gap-6">
      <Card title="Backup codes" description="Lost your codes, or used most of them? New ones replace every old one.">
        <Button
          label="Get new backup codes"
          variant="outline"
          loading={isRegenerating}
          onPress={(): void => void regenerate()}
          className="self-start"
        />
      </Card>
      <Card title="Turn off two-factor" description="Enter a current code from your authenticator app to turn it off.">
        <View className="gap-4">
          {entry.formError === undefined ? null : <Alert tone="error" message={entry.formError} />}
          <CodeField
            label="Code from the app"
            value={entry.code}
            onChange={entry.setCode}
            onComplete={turnOff}
            error={entry.error}
            loading={entry.isSending}
            testID="two-factor-disable-code"
          />
          <Button label="Turn off" variant="destructive" loading={entry.isSending} onPress={(): void => turnOff(entry.code)} />
        </View>
      </Card>
    </View>
  );
}

/**
 * Whether two-factor is on, in a line of its own under the title: the title wraps on a phone, and a badge beside it
 * would float at the top corner. Read as one sentence.
 */
function TwoFactorStatus({ isOn }: { readonly isOn: boolean }): ReactElement {
  return (
    <View
      accessible
      accessibilityLabel={`Two-factor authentication is ${isOn ? "on" : "off"}`}
      className="flex-row items-center gap-2"
    >
      <MutedText>Status</MutedText>
      <Badge label={isOn ? "On" : "Off"} tone={isOn ? "success" : "neutral"} />
    </View>
  );
}

/** The account's two-factor settings screen: turning it on and off, and new backup codes. */
export function TwoFactorSettingsScreen(): ReactElement {
  const { user } = useSignedInSession();
  const { startTwoFactorSetup } = useAccountCommands();
  const report = useAccountResult();
  const [stage, setStage] = useState<Stage>(IDLE);
  const [isStarting, setStarting] = useState(false);
  const showCodes = useCallback((codes: BackupCodes): void => setStage({ kind: "codes", codes }), []);
  const finish = useCallback((): void => setStage(IDLE), []);

  const start = useCallback(async (): Promise<void> => {
    setStarting(true);
    const result = await startTwoFactorSetup();
    setStarting(false);
    report(result, { onDone: (setup: TwoFactorSetup): void => setStage({ kind: "setup", setup }) });
  }, [report, startTwoFactorSetup]);

  return (
    <FormScreen testID="two-factor">
      <ScreenTitle title="Two-factor authentication" parent={ACCOUNT_PATHS.profile} />
      <TwoFactorStatus isOn={user.twoFactorEnabled} />
      <BodyText>
        Signing in asks for a code from an authenticator app as well as your password, so a stolen password is not enough.
      </BodyText>
      {stage.kind === "codes" ? <BackupCodesCard codes={stage.codes} onDone={finish} /> : null}
      {stage.kind === "setup" ? <SetupCard setup={stage.setup} onEnabled={showCodes} /> : null}
      {stage.kind === "idle" && user.twoFactorEnabled ? <EnabledCard onNewCodes={showCodes} /> : null}
      {stage.kind === "idle" && !user.twoFactorEnabled ? (
        <Button label="Set up two-factor" loading={isStarting} onPress={(): void => void start()} />
      ) : null}
    </FormScreen>
  );
}
