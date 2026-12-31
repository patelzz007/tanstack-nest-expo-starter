// Signing out on every device, this one included, behind a confirmation: it ends sessions the person cannot see from
// here, and they will have to sign in again too. Once it is done, the app sends them to sign in.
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
import { LogOutIcon } from "lucide-react";
import { type JSX, useState } from "react";

import { type AccountAction, AccountSection, FormAlert, settle } from "./account-parts";
import type { SubmitError } from "./form-feedback";

/** The words of signing out everywhere. */
export interface SignOutEverywhereLabels {
  readonly title: string;
  readonly description: string;
  readonly action: string;
  readonly confirmTitle: string;
  readonly confirmDescription: string;
  readonly confirm: string;
  readonly pending: string;
  readonly cancel: string;
}

/** Signing out everywhere, in English. */
export const SIGN_OUT_EVERYWHERE_LABELS: SignOutEverywhereLabels = {
  title: "Sign out everywhere",
  description: "Ends your session on every phone and browser, this one included. Useful if you lost a device.",
  action: "Sign out everywhere",
  confirmTitle: "Sign out on every device?",
  confirmDescription: "You are signed out here too. Anyone using your account on another device has to sign in again.",
  confirm: "Sign out everywhere",
  pending: "Signing out…",
  cancel: "Cancel",
};

export interface SignOutEverywhereProps {
  /** `signOutEverywhere` from `@repo/auth`, with the app's gateway. */
  readonly signOutEverywhere: AccountAction<undefined>;
  /** Every session has ended: the app sends the person to sign in, with this message. */
  readonly onDone: (message: string) => void;
  /** The session had already ended: the app sends the person to sign in, with this message. */
  readonly onSignedOut: (message: string) => void;
  readonly labels?: Partial<SignOutEverywhereLabels>;
}

/** Ends every session of the account, once confirmed. */
export function SignOutEverywhere({ signOutEverywhere, onDone, onSignedOut, labels }: SignOutEverywhereProps): JSX.Element {
  const text: SignOutEverywhereLabels = { ...SIGN_OUT_EVERYWHERE_LABELS, ...labels };
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  /** Signs out everywhere and tells the app, or says in the dialog why it could not. */
  const confirm = async (): Promise<void> => {
    setIsPending(true);
    setFailure(null);
    const result = await signOutEverywhere();
    setIsPending(false);
    settle(result, {
      onDone: (_value: undefined, message: string): void => {
        setIsOpen(false);
        onDone(message);
      },
      onError: ({ message }: SubmitError): void => setFailure(message),
      onSignedOut,
    });
  };

  return (
    <AccountSection title={text.title} description={text.description}>
      <AlertDialog
        open={isOpen}
        onOpenChange={(open: boolean): void => {
          // Nothing closes it while the sessions are being ended.
          if (isPending) return;
          setFailure(null);
          setIsOpen(open);
        }}
      >
        <AlertDialogTrigger render={<Button variant="outline" className="justify-self-start" />}>
          <LogOutIcon aria-hidden="true" />
          {text.action}
        </AlertDialogTrigger>
        <AlertDialogContent align="start" severity="warning" size="sm" className="w-[calc(100%-2rem)]">
          <AlertDialogHeader align="start">
            <AlertDialogTitle>{text.confirmTitle}</AlertDialogTitle>
            <AlertDialogDescription>{text.confirmDescription}</AlertDialogDescription>
          </AlertDialogHeader>
          <FormAlert message={failure} />
          <AlertDialogFooter className="mt-5 max-sm:*:w-full">
            <AlertDialogCancel disabled={isPending}>{text.cancel}</AlertDialogCancel>
            <AlertDialogAction
              severity="warning"
              confirmLoading={isPending}
              loadingLabel={text.pending}
              onConfirm={(): void => void confirm()}
            >
              {text.confirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AccountSection>
  );
}
