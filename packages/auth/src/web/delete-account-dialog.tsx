// Deleting the account: a destructive button that opens a dialog saying what is lost, which asks for the password so a
// session left open is not enough. A wrong password is said beside the field, which keeps the focus. Once it is done,
// the app sends the person away; nothing here navigates.
import { DeleteAccountSchema, type DeleteAccountInput } from "@repo/contracts";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@repo/ui/components/alert-dialog";
import { Button } from "@repo/ui/components/button";
import { PasswordField } from "@repo/ui/components/password-field";
import { revalidateLogic, useForm, useStore } from "@tanstack/react-form";
import { Trash2Icon } from "lucide-react";
import { type JSX, type RefObject, useEffect, useRef, useState } from "react";

import { type AccountCommand, AccountSection, FormAlert, isFieldInvalid, settle } from "./account-parts";
import { useFormFeedback } from "./form-feedback";

/** The words of deleting the account. */
export interface DeleteAccountLabels {
  readonly title: string;
  readonly description: string;
  readonly action: string;
  readonly confirmTitle: string;
  readonly confirmDescription: string;
  /** What is lost, one line each, read before the password is asked for. */
  readonly consequences: readonly string[];
  readonly password: string;
  readonly confirm: string;
  readonly pending: string;
  readonly cancel: string;
}

/** Deleting the account, in English. */
export const DELETE_ACCOUNT_LABELS: DeleteAccountLabels = {
  title: "Delete account",
  description: "Deletes your account and everything in it. This cannot be undone.",
  action: "Delete account",
  confirmTitle: "Delete your account?",
  confirmDescription: "Enter your password to confirm. Once it is deleted:",
  consequences: [
    "Your profile, passkeys and two-factor settings are gone for good.",
    "You are signed out on every device.",
    "Nobody, not even an administrator, can bring it back.",
  ],
  password: "Password",
  confirm: "Delete my account",
  pending: "Deleting…",
  cancel: "Keep my account",
};

export interface DeleteAccountDialogProps {
  /** `deleteAccount` from `@repo/auth`, with the app's gateway. */
  readonly deleteAccount: AccountCommand<DeleteAccountInput, undefined>;
  /** The account is deleted and signed out: the app sends the person away, with this message. */
  readonly onDone: (message: string) => void;
  /** The session had already ended: the app sends the person to sign in, with this message. */
  readonly onSignedOut: (message: string) => void;
  readonly labels?: Partial<DeleteAccountLabels>;
}

const FIELDS: readonly "password"[] = ["password"];

interface DeleteFormProps {
  readonly text: DeleteAccountLabels;
  readonly deleteAccount: AccountCommand<DeleteAccountInput, undefined>;
  readonly onDone: (message: string) => void;
  readonly onSignedOut: (message: string) => void;
  /** The password input, which the dialog focuses when it opens. */
  readonly passwordInput: RefObject<HTMLInputElement | null>;
  /** Told while the deletion is on its way, so that nothing closes the dialog meanwhile. */
  readonly onPendingChange: (isPending: boolean) => void;
}

/** The password and the buttons. It lives inside the dialog, so it starts empty each time the dialog opens. */
function DeleteForm({ text, deleteAccount, onDone, onSignedOut, passwordInput, onPendingChange }: DeleteFormProps): JSX.Element {
  const feedback = useFormFeedback(FIELDS);
  const form = useForm({
    defaultValues: { password: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: DeleteAccountSchema },
    onSubmitInvalid: ({ formApi }): void => {
      feedback.focusFirst((name: "password"): boolean => isFieldInvalid(formApi.getFieldMeta(name)));
    },
    onSubmit: async ({ value }): Promise<void> => {
      feedback.clear();
      settle(await deleteAccount(DeleteAccountSchema.parse(value)), {
        onDone: (_value: undefined, message: string): void => onDone(message),
        onError: feedback.show,
        onSignedOut,
      });
    },
  });
  const isSubmitting = useStore(form.store, (state): boolean => state.isSubmitting);
  const fieldRef = feedback.inputRef("password");

  useEffect((): void => onPendingChange(isSubmitting), [isSubmitting, onPendingChange]);

  return (
    <form
      noValidate
      className="grid w-full gap-4"
      onSubmit={(event): void => {
        event.preventDefault();
        if (!form.state.isSubmitting) void form.handleSubmit();
      }}
    >
      <FormAlert message={feedback.formError} />
      <form.Field name="password">
        {({ state, handleChange, handleBlur }): JSX.Element => (
          <PasswordField
            ref={(element: HTMLInputElement | null): void => {
              passwordInput.current = element;
              fieldRef(element);
            }}
            label={text.password}
            name="password"
            autoComplete="current-password"
            value={state.value}
            errors={[...state.meta.errors, ...feedback.fieldErrors("password")]}
            onBlur={handleBlur}
            onChange={(event): void => {
              feedback.clearField("password");
              handleChange(event.target.value);
            }}
          />
        )}
      </form.Field>
      <AlertDialogFooter className="mt-1 max-sm:*:w-full">
        <AlertDialogCancel disabled={isSubmitting}>{text.cancel}</AlertDialogCancel>
        <AlertDialogAction type="submit" severity="critical" confirmLoading={isSubmitting} loadingLabel={text.pending}>
          {text.confirm}
        </AlertDialogAction>
      </AlertDialogFooter>
    </form>
  );
}

/** Deletes the account once the password confirms it, after saying plainly what is lost. */
export function DeleteAccountDialog({ deleteAccount, onDone, onSignedOut, labels }: DeleteAccountDialogProps): JSX.Element {
  const text: DeleteAccountLabels = { ...DELETE_ACCOUNT_LABELS, ...labels };
  const [isOpen, setIsOpen] = useState(false);
  const isPending = useRef(false);
  const passwordInput = useRef<HTMLInputElement | null>(null);

  return (
    <AccountSection title={text.title} description={text.description}>
      <AlertDialog
        open={isOpen}
        onOpenChange={(open: boolean): void => {
          // Nothing closes it while the account is being deleted.
          if (!isPending.current) setIsOpen(open);
        }}
      >
        <AlertDialogTrigger render={<Button variant="destructive" className="justify-self-start" />}>
          <Trash2Icon aria-hidden="true" />
          {text.action}
        </AlertDialogTrigger>
        <AlertDialogContent
          align="start"
          severity="critical"
          size="sm"
          className="w-[calc(100%-2rem)]"
          initialFocus={passwordInput}
        >
          <AlertDialogHeader align="start">
            <AlertDialogTitle>{text.confirmTitle}</AlertDialogTitle>
            <AlertDialogDescription>{text.confirmDescription}</AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="w-full list-disc space-y-1 ps-4 text-sm text-muted-foreground">
            {text.consequences.map((line: string) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <DeleteForm
            text={text}
            deleteAccount={deleteAccount}
            passwordInput={passwordInput}
            onPendingChange={(pending: boolean): void => {
              isPending.current = pending;
            }}
            onDone={(message: string): void => {
              setIsOpen(false);
              onDone(message);
            }}
            onSignedOut={onSignedOut}
          />
        </AlertDialogContent>
      </AlertDialog>
    </AccountSection>
  );
}
