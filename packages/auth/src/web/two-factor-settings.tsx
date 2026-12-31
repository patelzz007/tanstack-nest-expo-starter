// Two-factor authentication on the security page. Off, it offers to set it up: a QR code and the key behind it for the
// authenticator app, then a first code to prove the app has it, then the backup codes, shown once. On, it offers new
// backup codes (after a confirmation, as the old ones stop working) and turning it off with a current code, so that a
// session left open is not enough. Each step moves the focus to where the next thing to do is.
import {
  type BackupCodes,
  type Session,
  TwoFactorCodeSchema,
  type TwoFactorCodeInput,
  type TwoFactorSetup,
} from "@repo/contracts";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { QrCode } from "@repo/ui/components/qr-code";
import { useCopyToClipboard } from "@repo/ui/hooks/use-copy-to-clipboard";
import { revalidateLogic, useForm, useStore } from "@tanstack/react-form";
import { CopyIcon } from "lucide-react";
import { type JSX, type RefObject, useEffect, useRef, useState } from "react";

import type { TwoFactorEnabled } from "../application/account";
import {
  type AccountAction,
  type AccountCommand,
  AccountSection,
  FormAlert,
  isFieldInvalid,
  settle,
  StatusMessage,
} from "./account-parts";
import { BACKUP_CODES_LABELS, type BackupCodesLabels, BackupCodesPanel } from "./backup-codes-panel";
import { type SubmitError, useFormFeedback } from "./form-feedback";
import { TextField } from "./text-field";

/** The words of the two-factor settings. */
export interface TwoFactorSettingsLabels {
  readonly title: string;
  readonly description: string;
  readonly on: string;
  readonly off: string;
  readonly onSummary: string;
  readonly offSummary: string;
  readonly start: string;
  readonly starting: string;
  readonly setupHeading: string;
  readonly setupHint: string;
  readonly qrCode: string;
  readonly secret: string;
  readonly copySecret: string;
  readonly secretCopied: string;
  readonly secretCopyFailed: string;
  readonly code: string;
  readonly codeHint: string;
  readonly confirm: string;
  readonly confirming: string;
  readonly cancel: string;
  readonly turnOff: string;
  readonly turnOffHint: string;
  readonly turningOff: string;
  readonly regenerate: string;
  readonly regenerateTitle: string;
  readonly regenerateDescription: string;
  readonly regenerateConfirm: string;
  readonly regenerating: string;
  readonly backupCodes: BackupCodesLabels;
}

/** The two-factor settings' words in English. */
export const TWO_FACTOR_SETTINGS_LABELS: TwoFactorSettingsLabels = {
  title: "Two-factor authentication",
  description: "A code from an authenticator app on your phone, as well as your password, each time you sign in.",
  on: "On",
  off: "Off",
  onSummary: "Signing in asks for a code from your authenticator app.",
  offSummary: "Turn it on so that your password alone is not enough to sign in.",
  start: "Set up two-factor authentication",
  starting: "Setting up…",
  setupHeading: "Scan the QR code",
  setupHint: "In your authenticator app, add an account and scan this code, or type in the setup key.",
  qrCode: "QR code for your authenticator app",
  secret: "Setup key",
  copySecret: "Copy setup key",
  secretCopied: "Setup key copied.",
  secretCopyFailed: "The key could not be copied. Select it and copy it yourself.",
  code: "Code from the app",
  codeHint: "The 6-digit code your authenticator app shows now.",
  confirm: "Turn on",
  confirming: "Turning on…",
  cancel: "Cancel",
  turnOff: "Turn off",
  turnOffHint: "Enter a code from your authenticator app to turn two-factor authentication off.",
  turningOff: "Turning off…",
  regenerate: "Get new backup codes",
  regenerateTitle: "Get new backup codes?",
  regenerateDescription: "Your current backup codes stop working at once. Save the new ones somewhere safe.",
  regenerateConfirm: "Get new codes",
  regenerating: "Getting new codes…",
  backupCodes: BACKUP_CODES_LABELS,
};

export interface TwoFactorSettingsProps {
  /** Whether two-factor authentication is on for the person signed in, from the session. */
  readonly isEnabled: boolean;
  /** The account commands from `@repo/auth`, with the app's gateway. */
  readonly startTwoFactorSetup: AccountAction<TwoFactorSetup>;
  readonly confirmTwoFactorSetup: AccountCommand<TwoFactorCodeInput, TwoFactorEnabled>;
  readonly disableTwoFactor: AccountCommand<TwoFactorCodeInput, Session>;
  readonly regenerateBackupCodes: AccountAction<BackupCodes>;
  /** After two-factor is turned on or off, with the session as it is now. */
  readonly onSessionChange?: (session: Session) => void;
  /** The session ended meanwhile: the app sends the person to sign in, with this message. */
  readonly onSignedOut: (message: string) => void;
  readonly labels?: Partial<TwoFactorSettingsLabels>;
}

/** Where the settings are: off, setting up, showing new backup codes, on, or asking for a code to turn off. */
type View =
  | { readonly step: "off" }
  | { readonly step: "setup"; readonly setup: TwoFactorSetup }
  | { readonly step: "codes"; readonly codes: BackupCodes }
  | { readonly step: "on" }
  | { readonly step: "turningOff" };

/** What takes the focus once a step is drawn, when a button that was used is gone. */
type FocusTarget = "summary" | "start" | "turnOff";

const CODE_FIELDS: readonly "code"[] = ["code"];

interface CodeFormProps<TValue> {
  readonly label: string;
  readonly hint: string;
  readonly submit: string;
  readonly pending: string;
  readonly cancel: string;
  readonly command: AccountCommand<TwoFactorCodeInput, TValue>;
  readonly onDone: (value: TValue, message: string) => void;
  readonly onCancel: () => void;
  readonly onSignedOut: (message: string) => void;
  /** Whether the code field takes the focus when the form appears. */
  readonly focusOnOpen: boolean;
}

/** A code from the authenticator app, to turn two-factor on or off. A wrong code is said beside the field. */
function CodeForm<TValue>({
  label,
  hint,
  submit,
  pending,
  cancel,
  command,
  onDone,
  onCancel,
  onSignedOut,
  focusOnOpen,
}: CodeFormProps<TValue>): JSX.Element {
  const feedback = useFormFeedback(CODE_FIELDS);
  const input = useRef<HTMLInputElement | null>(null);
  const form = useForm({
    defaultValues: { code: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: TwoFactorCodeSchema },
    onSubmitInvalid: ({ formApi }): void => {
      feedback.focusFirst((name: "code"): boolean => isFieldInvalid(formApi.getFieldMeta(name)));
    },
    onSubmit: async ({ value }): Promise<void> => {
      feedback.clear();
      settle(await command(TwoFactorCodeSchema.parse(value)), { onDone, onError: feedback.show, onSignedOut });
    },
  });
  const isSubmitting = useStore(form.store, (state): boolean => state.isSubmitting);
  const fieldRef = feedback.inputRef("code");

  useEffect((): void => {
    if (focusOnOpen) input.current?.focus();
  }, [focusOnOpen]);

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event): void => {
        event.preventDefault();
        if (!form.state.isSubmitting) void form.handleSubmit();
      }}
    >
      <FormAlert message={feedback.formError} />
      <form.Field name="code">
        {({ state, handleChange, handleBlur }): JSX.Element => (
          <TextField
            ref={(element: HTMLInputElement | null): void => {
              input.current = element;
              fieldRef(element);
            }}
            label={label}
            description={hint}
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            spellCheck={false}
            className="max-w-48 font-mono tracking-widest"
            value={state.value}
            errors={[...state.meta.errors, ...feedback.fieldErrors("code")]}
            onBlur={handleBlur}
            onChange={(event): void => {
              feedback.clearField("code");
              handleChange(event.target.value);
            }}
          />
        )}
      </form.Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={isSubmitting}>
          {isSubmitting ? pending : submit}
        </Button>
        <Button variant="outline" disabled={isSubmitting} onClick={onCancel}>
          {cancel}
        </Button>
      </div>
    </form>
  );
}

/** Splits a setup key into groups of four, which are easier to read and to type. */
function grouped(secret: string): string {
  return secret.replace(/(.{4})(?=.)/g, "$1 ");
}

interface SetupStepProps {
  readonly setup: TwoFactorSetup;
  readonly text: TwoFactorSettingsLabels;
}

/** The QR code and the setup key for the app. Its heading takes the focus, so that reading starts at the start. */
function SetupStep({ setup, text }: SetupStepProps): JSX.Element {
  const heading = useRef<HTMLHeadingElement>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const { isCopied, copyToClipboard } = useCopyToClipboard({ onError: (): void => setCopyFailed(true) });

  useEffect((): void => heading.current?.focus(), []);

  return (
    <div className="grid gap-3">
      <h3 ref={heading} tabIndex={-1} className="text-sm font-semibold outline-none">
        {text.setupHeading}
      </h3>
      <p className="text-sm text-muted-foreground">{text.setupHint}</p>
      <QrCode value={setup.otpauthUri} label={text.qrCode} size={176} className="justify-self-start" />
      <div className="grid gap-1.5">
        <p className="text-sm font-medium">{text.secret}</p>
        <div className="flex flex-wrap items-center gap-2">
          <code className="rounded-md bg-muted px-2 py-1 font-mono text-sm break-all select-all">{grouped(setup.secret)}</code>
          <Button
            variant="outline"
            size="sm"
            onClick={(): void => {
              setCopyFailed(false);
              copyToClipboard(setup.secret);
            }}
          >
            <CopyIcon aria-hidden="true" />
            {text.copySecret}
          </Button>
          <StatusMessage message={copyFailed ? text.secretCopyFailed : isCopied ? text.secretCopied : null} />
        </div>
      </div>
    </div>
  );
}

/** Turns two-factor authentication on and off, and replaces its backup codes. */
export function TwoFactorSettings({
  isEnabled,
  startTwoFactorSetup,
  confirmTwoFactorSetup,
  disableTwoFactor,
  regenerateBackupCodes,
  onSessionChange,
  onSignedOut,
  labels,
}: TwoFactorSettingsProps): JSX.Element {
  const text: TwoFactorSettingsLabels = { ...TWO_FACTOR_SETTINGS_LABELS, ...labels };
  const [view, setView] = useState<View>({ step: isEnabled ? "on" : "off" });
  const [knownEnabled, setKnownEnabled] = useState(isEnabled);
  const [status, setStatus] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [isAskingToRegenerate, setIsAskingToRegenerate] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [regenerateFailure, setRegenerateFailure] = useState<string | null>(null);
  const regenerated = useRef(false);
  const focusNext = useRef<FocusTarget | null>(null);
  const summary = useRef<HTMLParagraphElement>(null);
  const start = useRef<HTMLElement>(null);
  const turnOff = useRef<HTMLElement>(null);
  const targets: Readonly<Record<FocusTarget, RefObject<HTMLElement | null>>> = { summary, start, turnOff };

  // The session changed elsewhere, such as in another tab: follow it, unless a step is half done here.
  if (isEnabled !== knownEnabled) {
    setKnownEnabled(isEnabled);
    if (view.step === "on" || view.step === "off") setView({ step: isEnabled ? "on" : "off" });
  }

  useEffect((): void => {
    const target = focusNext.current;
    focusNext.current = null;
    if (target !== null) targets[target].current?.focus();
  });

  /** Moves to `next`, and the focus to `target` once it is drawn. */
  const go = (next: View, target?: FocusTarget): void => {
    focusNext.current = target ?? null;
    setView(next);
  };

  /** Shows a failure that belongs to no field above the settings. */
  const fail = ({ message }: SubmitError): void => setFailure(message);

  /** Announces a step that worked, and drops any failure from before. */
  const announce = (message: string): void => {
    setFailure(null);
    setStatus(message);
  };

  /** Starts the setup: a new key for the app. Nothing changes on the account until a code confirms it. */
  const startSetup = async (): Promise<void> => {
    setIsStarting(true);
    setStatus(null);
    const result = await startTwoFactorSetup();
    setIsStarting(false);
    settle(result, {
      onDone: (setup: TwoFactorSetup, message: string): void => {
        announce(message);
        go({ step: "setup", setup });
      },
      onError: fail,
      onSignedOut,
    });
  };

  /** Makes new backup codes, once the person has confirmed that the old ones may stop working. */
  const regenerate = async (): Promise<void> => {
    setIsRegenerating(true);
    setRegenerateFailure(null);
    const result = await regenerateBackupCodes();
    setIsRegenerating(false);
    settle(result, {
      onDone: (codes: BackupCodes, message: string): void => {
        regenerated.current = true;
        setIsAskingToRegenerate(false);
        announce(message);
        go({ step: "codes", codes });
      },
      onError: ({ message }: SubmitError): void => setRegenerateFailure(message),
      onSignedOut,
    });
  };

  const isOn = view.step === "on" || view.step === "turningOff" || view.step === "codes";

  return (
    <AccountSection title={text.title} description={text.description}>
      <FormAlert message={failure} />
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Badge variant={isOn ? "success-light" : "secondary"}>{isOn ? text.on : text.off}</Badge>
        <p ref={summary} tabIndex={-1} className="text-sm text-muted-foreground outline-none">
          {isOn ? text.onSummary : text.offSummary}
        </p>
        {/* On a line of its own: what the last step did, announced politely. */}
        <div className="basis-full">
          <StatusMessage message={status} />
        </div>
      </div>

      {view.step === "off" ? (
        <Button ref={start} className="justify-self-start" loading={isStarting} onClick={(): void => void startSetup()}>
          {isStarting ? text.starting : text.start}
        </Button>
      ) : null}

      {view.step === "setup" ? (
        <>
          <SetupStep setup={view.setup} text={text} />
          <CodeForm
            label={text.code}
            hint={text.codeHint}
            submit={text.confirm}
            pending={text.confirming}
            cancel={text.cancel}
            command={confirmTwoFactorSetup}
            focusOnOpen={false}
            onDone={({ session, backupCodes }: TwoFactorEnabled, message: string): void => {
              announce(message);
              go({ step: "codes", codes: backupCodes });
              onSessionChange?.(session);
            }}
            onCancel={(): void => {
              setStatus(null);
              go({ step: "off" }, "start");
            }}
            onSignedOut={onSignedOut}
          />
        </>
      ) : null}

      {view.step === "codes" ? (
        <BackupCodesPanel
          codes={view.codes}
          labels={text.backupCodes}
          onSaved={(): void => {
            setStatus(null);
            go({ step: "on" }, "summary");
          }}
        />
      ) : null}

      {view.step === "on" ? (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={(): void => {
              regenerated.current = false;
              setRegenerateFailure(null);
              setIsAskingToRegenerate(true);
            }}
          >
            {text.regenerate}
          </Button>
          <Button ref={turnOff} variant="outline" onClick={(): void => go({ step: "turningOff" })}>
            {text.turnOff}
          </Button>
        </div>
      ) : null}

      {view.step === "turningOff" ? (
        <CodeForm
          label={text.code}
          hint={text.turnOffHint}
          submit={text.turnOff}
          pending={text.turningOff}
          cancel={text.cancel}
          command={disableTwoFactor}
          focusOnOpen
          onDone={(session: Session, message: string): void => {
            announce(message);
            go({ step: "off" }, "summary");
            onSessionChange?.(session);
          }}
          onCancel={(): void => go({ step: "on" }, "turnOff")}
          onSignedOut={onSignedOut}
        />
      ) : null}

      <AlertDialog
        open={isAskingToRegenerate}
        onOpenChange={(open: boolean): void => {
          // Nothing closes it while the new codes are on their way: they are shown only once.
          if (!isRegenerating) setIsAskingToRegenerate(open);
        }}
      >
        <AlertDialogContent
          align="start"
          severity="warning"
          size="sm"
          className="w-[calc(100%-2rem)]"
          // After new codes, the focus is on them; after Cancel, back on the button that asked.
          finalFocus={(): boolean => !regenerated.current}
        >
          <AlertDialogHeader align="start">
            <AlertDialogTitle>{text.regenerateTitle}</AlertDialogTitle>
            <AlertDialogDescription>{text.regenerateDescription}</AlertDialogDescription>
          </AlertDialogHeader>
          <FormAlert message={regenerateFailure} />
          <AlertDialogFooter className="mt-5 max-sm:*:w-full">
            <AlertDialogCancel disabled={isRegenerating}>{text.cancel}</AlertDialogCancel>
            <AlertDialogAction
              severity="warning"
              confirmLoading={isRegenerating}
              loadingLabel={text.regenerating}
              onConfirm={(): void => void regenerate()}
            >
              {text.regenerateConfirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AccountSection>
  );
}
