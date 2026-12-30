// The second step of signing in: the 6-digit code from an authenticator app, or a backup code instead. The app binds the
// challenge from the first step into both actions, so the form sees only the code. A wrong code stays on the form beside
// the field; a challenge that took too long leads back to sign in (`signIn`), and a right code signs in (`go`).
import { type BackupCodeInput, BackupCodeSchema, type TwoFactorCodeInput, TwoFactorCodeSchema } from "@repo/contracts";
import { Button } from "@repo/ui/components/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@repo/ui/components/field";
import { FormShell } from "@repo/ui/components/form-shell";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@repo/ui/components/input-otp";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { type JSX, useEffect, useId, useRef, useState } from "react";

import type { AuthStep } from "../application/auth-step";
import { useAuthCommand } from "./auth-command";
import { useFormFeedback } from "./form-feedback";
import { TextField } from "./text-field";

/** What the two-factor form can ask the app to do; the challenge is already bound in. */
export interface TwoFactorActions {
  readonly verifyTwoFactor: (input: TwoFactorCodeInput) => Promise<AuthStep>;
  readonly redeemBackupCode: (input: BackupCodeInput) => Promise<AuthStep>;
}

/** Which code the form asks for. */
export type TwoFactorMode = "app" | "backup";

/** The form's own words. */
export interface TwoFactorFormCopy {
  /** The code field's name for screen readers; the page's description says the same to everyone. */
  readonly code: string;
  readonly backupCode: string;
  readonly backupCodePlaceholder: string;
  readonly submit: string;
  readonly submitting: string;
  readonly useBackupCode: string;
  readonly useApp: string;
}

export const TWO_FACTOR_FORM_COPY: TwoFactorFormCopy = {
  code: "Authentication code",
  backupCode: "Backup code",
  backupCodePlaceholder: "ABCD-1234",
  submit: "Verify",
  submitting: "Verifying…",
  useBackupCode: "Use a backup code instead",
  useApp: "Use your authenticator app instead",
};

export interface TwoFactorFormProps {
  readonly actions: TwoFactorActions;
  /** `go` once the code is right, or `signIn` when the challenge has expired. */
  readonly onNextStep: (step: AuthStep) => void;
  /** Called when the person switches codes, so the page can change its description. */
  readonly onModeChange?: (mode: TwoFactorMode) => void;
  readonly copy?: Partial<TwoFactorFormCopy>;
}

type CodeField = "code";
const FIELDS: readonly CodeField[] = ["code"];
/** One slot per digit of the code. */
const SLOTS: readonly number[] = [0, 1, 2, 3, 4, 5];
const DIGITS_ONLY = "^\\d*$";

/** Removes spaces from a pasted code, so that "123 456" fills the six slots. */
function withoutSpaces(pasted: string): string {
  return pasted.replaceAll(/\s/gu, "");
}

interface EntryProps {
  readonly text: TwoFactorFormCopy;
  readonly onNextStep: (step: AuthStep) => void;
  /** Whether the field takes focus when it appears, as it does after the person switches codes. */
  readonly focusOnMount: boolean;
  /** Told when a check starts and ends, so the switch to the other code waits for it. */
  readonly onPendingChange: (pending: boolean) => void;
}

/** Tells the form whether this entry's check is running. */
function useReportPending(pending: boolean, onPendingChange: (pending: boolean) => void): void {
  useEffect((): void => onPendingChange(pending), [pending, onPendingChange]);
}

/** Focuses a field's input once it is mounted, if asked to. */
function useFocusOnMount(focusOnMount: boolean): (element: HTMLElement | null) => void {
  const element = useRef<HTMLElement | null>(null);
  useEffect((): void => {
    if (focusOnMount) element.current?.focus();
  }, [focusOnMount]);
  return (next: HTMLElement | null): void => {
    element.current = next;
  };
}

/** The six digits from the authenticator app. */
function AppCodeEntry({
  text,
  onNextStep,
  focusOnMount,
  onPendingChange,
  verify,
}: EntryProps & { readonly verify: TwoFactorActions["verifyTwoFactor"] }): JSX.Element {
  const feedback = useFormFeedback(FIELDS);
  const { pending, run } = useAuthCommand<"verify">(feedback, onNextStep);
  useReportPending(pending !== null, onPendingChange);
  const focusRef = useFocusOnMount(focusOnMount);
  const id = useId();

  const form = useForm({
    defaultValues: { code: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: TwoFactorCodeSchema },
    onSubmitInvalid: ({ formApi }): void =>
      feedback.focusFirst((name: CodeField): boolean => Boolean(formApi.getFieldMeta(name)?.errors.length)),
    onSubmit: async ({ value }): Promise<void> => {
      await run("verify", () => verify(TwoFactorCodeSchema.parse(value)));
    },
  });

  return (
    <FormShell
      error={feedback.formError}
      isLoading={pending !== null}
      submitLabel={text.submit}
      loadingLabel={text.submitting}
      submitClassName="h-11 text-base"
      onSubmit={(event): void => {
        event.preventDefault();
        if (form.state.isSubmitting) return;
        void form.handleSubmit();
      }}
    >
      <FieldGroup className="pb-3">
        <form.Field name="code">
          {(field): JSX.Element => {
            const errors = [...field.state.meta.errors, ...feedback.fieldErrors("code")];
            const invalid = errors.some((error): boolean => Boolean(error?.message));
            return (
              <Field data-invalid={invalid} className="items-center gap-2">
                <FieldLabel htmlFor={id} className="sr-only">
                  {text.code}
                </FieldLabel>
                <InputOTP
                  ref={(element: HTMLInputElement | null): void => {
                    feedback.inputRef("code")(element);
                    focusRef(element);
                  }}
                  id={id}
                  name="code"
                  maxLength={SLOTS.length}
                  pattern={DIGITS_ONLY}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pasteTransformer={withoutSpaces}
                  containerClassName="justify-center"
                  value={field.state.value}
                  aria-invalid={invalid}
                  aria-describedby={invalid ? `${id}-error` : undefined}
                  onBlur={field.handleBlur}
                  onChange={(code: string): void => {
                    field.handleChange(code);
                    feedback.clearField("code");
                  }}
                >
                  <InputOTPGroup>
                    {SLOTS.map((index: number): JSX.Element => (
                      <InputOTPSlot key={index} index={index} aria-invalid={invalid} className="size-12 bg-card text-base" />
                    ))}
                  </InputOTPGroup>
                </InputOTP>
                <FieldError id={`${id}-error`} className="text-center" errors={errors} />
              </Field>
            );
          }}
        </form.Field>
      </FieldGroup>
    </FormShell>
  );
}

/** One of the backup codes saved when two-factor authentication was turned on. */
function BackupCodeEntry({
  text,
  onNextStep,
  focusOnMount,
  onPendingChange,
  redeem,
}: EntryProps & { readonly redeem: TwoFactorActions["redeemBackupCode"] }): JSX.Element {
  const feedback = useFormFeedback(FIELDS);
  const { pending, run } = useAuthCommand<"redeem">(feedback, onNextStep);
  useReportPending(pending !== null, onPendingChange);
  const focusRef = useFocusOnMount(focusOnMount);

  const form = useForm({
    defaultValues: { code: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: BackupCodeSchema },
    onSubmitInvalid: ({ formApi }): void =>
      feedback.focusFirst((name: CodeField): boolean => Boolean(formApi.getFieldMeta(name)?.errors.length)),
    onSubmit: async ({ value }): Promise<void> => {
      await run("redeem", () => redeem(BackupCodeSchema.parse(value)));
    },
  });

  return (
    <FormShell
      error={feedback.formError}
      isLoading={pending !== null}
      submitLabel={text.submit}
      loadingLabel={text.submitting}
      submitClassName="h-11 text-base"
      onSubmit={(event): void => {
        event.preventDefault();
        if (form.state.isSubmitting) return;
        void form.handleSubmit();
      }}
    >
      <FieldGroup className="pb-3">
        <form.Field name="code">
          {(field): JSX.Element => (
            <TextField
              ref={(element: HTMLInputElement | null): void => {
                feedback.inputRef("code")(element);
                focusRef(element);
              }}
              label={text.backupCode}
              name="code"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder={text.backupCodePlaceholder}
              value={field.state.value}
              errors={[...field.state.meta.errors, ...feedback.fieldErrors("code")]}
              onBlur={field.handleBlur}
              onChange={(event): void => {
                field.handleChange(event.target.value);
                feedback.clearField("code");
              }}
            />
          )}
        </form.Field>
      </FieldGroup>
    </FormShell>
  );
}

/** Asks for the code from the authenticator app, or a backup code instead. */
export function TwoFactorForm({ actions, onNextStep, onModeChange, copy }: TwoFactorFormProps): JSX.Element {
  const text: TwoFactorFormCopy = { ...TWO_FACTOR_FORM_COPY, ...copy };
  const [mode, setMode] = useState<TwoFactorMode>("app");
  const [switched, setSwitched] = useState(false);
  // While a code is being checked, switching would drop the check's answer with the field that asked.
  const [checking, setChecking] = useState(false);

  /** Switches codes; the new field takes focus, so the person can type at once. */
  const switchTo = (next: TwoFactorMode): void => {
    setSwitched(true);
    setMode(next);
    onModeChange?.(next);
  };

  return (
    <div className="flex flex-col gap-4">
      {mode === "app" ? (
        <AppCodeEntry
          text={text}
          onNextStep={onNextStep}
          focusOnMount={switched}
          onPendingChange={setChecking}
          verify={actions.verifyTwoFactor}
        />
      ) : (
        <BackupCodeEntry
          text={text}
          onNextStep={onNextStep}
          focusOnMount={switched}
          onPendingChange={setChecking}
          redeem={actions.redeemBackupCode}
        />
      )}
      <Button
        variant="link"
        className="self-center"
        disabled={checking}
        onClick={(): void => switchTo(mode === "app" ? "backup" : "app")}
      >
        {mode === "app" ? text.useBackupCode : text.useApp}
      </Button>
    </div>
  );
}
