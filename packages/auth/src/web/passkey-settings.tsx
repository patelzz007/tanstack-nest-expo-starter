// The passkeys on the security page: each one with its name, when it was added and when it last signed in, a button to
// add one, and removing one behind a confirmation, as it cannot be undone from here. Dates are in the reader's time zone
// once the page runs; the server, which does not know that zone, writes them in UTC first, so the two agree.
import type { Passkey } from "@repo/contracts";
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
import { Button } from "@repo/ui/components/button";
import { useIsClient } from "@repo/ui/hooks/use-is-client";
import { KeyRoundIcon, PlusIcon } from "lucide-react";
import { type JSX, useRef, useState } from "react";

import { type AccountAction, type AccountCommand, AccountSection, FormAlert, settle, StatusMessage } from "./account-parts";
import type { SubmitError } from "./form-feedback";

/** The words of the passkey settings. */
export interface PasskeySettingsLabels {
  readonly title: string;
  readonly description: string;
  /** The accessible name of the list. */
  readonly list: string;
  readonly empty: string;
  readonly added: string;
  readonly lastUsed: string;
  readonly neverUsed: string;
  readonly add: string;
  readonly adding: string;
  readonly remove: string;
  /** The remove button's accessible name, which says which passkey it removes. */
  readonly removeNamed: (name: string) => string;
  readonly removeTitle: (name: string) => string;
  readonly removeDescription: string;
  readonly removeConfirm: string;
  readonly removing: string;
  readonly keep: string;
}

/** The passkey settings' words in English. */
export const PASSKEY_SETTINGS_LABELS: PasskeySettingsLabels = {
  title: "Passkeys",
  description: "Sign in with your fingerprint, face or screen lock instead of a password.",
  list: "Your passkeys",
  empty: "No passkeys yet. Add one to sign in on this device without typing a password.",
  added: "Added",
  lastUsed: "Last used",
  neverUsed: "Not used yet",
  add: "Add a passkey",
  adding: "Waiting for your device…",
  remove: "Remove",
  removeNamed: (name: string): string => `Remove ${name}`,
  removeTitle: (name: string): string => `Remove “${name}”?`,
  removeDescription: "You can no longer sign in with this passkey. Your password and other passkeys still work.",
  removeConfirm: "Remove passkey",
  removing: "Removing…",
  keep: "Keep it",
};

export interface PasskeySettingsProps {
  /** The passkeys of the account, from `listPasskeys`. */
  readonly passkeys: readonly Passkey[];
  /** The account commands from `@repo/auth`, with the app's gateway. */
  readonly addPasskey: AccountAction<Passkey>;
  readonly removePasskey: AccountCommand<string, undefined>;
  /** After a passkey was added or removed, so that the app can read the list again. */
  readonly onChange?: () => void;
  /** The session ended meanwhile: the app sends the person to sign in, with this message. */
  readonly onSignedOut: (message: string) => void;
  readonly labels?: Partial<PasskeySettingsLabels>;
}

/** Makes the format of a passkey's dates: the day, in English, in `timeZone` or the reader's own. */
function dateFormat(timeZone: string | undefined): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone });
}

/** A day in the reader's time zone; in UTC until the page runs, so that the server and the browser agree. */
function PasskeyDate({ epochMs }: { readonly epochMs: number }): JSX.Element {
  const isClient = useIsClient();
  return (
    <time dateTime={new Date(epochMs).toISOString()} className="tabular-nums">
      {dateFormat(isClient ? undefined : "UTC").format(epochMs)}
    </time>
  );
}

/** Lists, adds and removes passkeys. */
export function PasskeySettings({
  passkeys,
  addPasskey,
  removePasskey,
  onChange,
  onSignedOut,
  labels,
}: PasskeySettingsProps): JSX.Element {
  const text: PasskeySettingsLabels = { ...PASSKEY_SETTINGS_LABELS, ...labels };
  const [given, setGiven] = useState(passkeys);
  const [list, setList] = useState(passkeys);
  const [status, setStatus] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  // The passkey asked about last. It stays after the dialog closes, so that the dialog does not go blank as it fades.
  const [asked, setAsked] = useState<Passkey | null>(null);
  const [isAsking, setIsAsking] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const [removeFailure, setRemoveFailure] = useState<string | null>(null);
  const removed = useRef(false);
  const addButton = useRef<HTMLElement>(null);

  // The app read the list again: show what it read.
  if (passkeys !== given) {
    setGiven(passkeys);
    setList(passkeys);
  }

  /** Announces a change that worked, and drops any failure from before. */
  const announce = (message: string): void => {
    setFailure(null);
    setStatus(message);
  };

  /** Asks the browser or the phone for a new passkey. */
  const add = async (): Promise<void> => {
    setIsAdding(true);
    setStatus(null);
    const result = await addPasskey();
    setIsAdding(false);
    settle(result, {
      onDone: (passkey: Passkey, message: string): void => {
        setList((current: readonly Passkey[]): readonly Passkey[] => [...current, passkey]);
        announce(message);
        onChange?.();
      },
      onError: ({ message }: SubmitError): void => setFailure(message),
      onSignedOut,
    });
  };

  /** Removes the passkey asked about, once confirmed. */
  const remove = async (passkey: Passkey): Promise<void> => {
    setIsRemoving(true);
    setRemoveFailure(null);
    const result = await removePasskey(passkey.id);
    setIsRemoving(false);
    settle(result, {
      onDone: (_value: undefined, message: string): void => {
        removed.current = true;
        setIsAsking(false);
        setList((current: readonly Passkey[]): readonly Passkey[] =>
          current.filter(({ id }: Passkey): boolean => id !== passkey.id),
        );
        announce(message);
        onChange?.();
      },
      onError: ({ message }: SubmitError): void => setRemoveFailure(message),
      onSignedOut,
    });
  };

  return (
    <AccountSection title={text.title} description={text.description}>
      <FormAlert message={failure} />
      {list.length === 0 ? (
        <p className="text-sm text-muted-foreground">{text.empty}</p>
      ) : (
        <ul aria-label={text.list} className="divide-y divide-border rounded-lg border border-border">
          {list.map((passkey: Passkey) => (
            <li key={passkey.id} className="flex flex-wrap items-center gap-3 p-3">
              <KeyRoundIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <div className="grid min-w-0 flex-1 gap-0.5">
                <p className="text-sm font-medium wrap-anywhere">{passkey.name}</p>
                <p className="text-xs text-muted-foreground">
                  {text.added} <PasskeyDate epochMs={passkey.createdAt} />
                  {" · "}
                  {passkey.lastUsedAt === undefined ? (
                    text.neverUsed
                  ) : (
                    <>
                      {text.lastUsed} <PasskeyDate epochMs={passkey.lastUsedAt} />
                    </>
                  )}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                aria-label={text.removeNamed(passkey.name)}
                onClick={(): void => {
                  removed.current = false;
                  setRemoveFailure(null);
                  setAsked(passkey);
                  setIsAsking(true);
                }}
              >
                {text.remove}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button ref={addButton} variant="outline" loading={isAdding} onClick={(): void => void add()}>
          {isAdding ? null : <PlusIcon aria-hidden="true" />}
          {isAdding ? text.adding : text.add}
        </Button>
        <StatusMessage message={status} />
      </div>

      {asked === null ? null : (
        <AlertDialog
          open={isAsking}
          onOpenChange={(open: boolean): void => {
            // Nothing closes it while the passkey is being removed.
            if (!isRemoving) setIsAsking(open);
          }}
        >
          <AlertDialogContent
            align="start"
            severity="critical"
            size="sm"
            className="w-[calc(100%-2rem)]"
            // The row of a removed passkey is gone, so the focus goes to adding one; after Cancel, back to its button.
            finalFocus={(): HTMLElement | null | true => (removed.current ? addButton.current : true)}
          >
            <AlertDialogHeader align="start">
              <AlertDialogTitle className="wrap-anywhere">{text.removeTitle(asked.name)}</AlertDialogTitle>
              <AlertDialogDescription>{text.removeDescription}</AlertDialogDescription>
            </AlertDialogHeader>
            <FormAlert message={removeFailure} />
            <AlertDialogFooter className="mt-5 max-sm:*:w-full">
              <AlertDialogCancel disabled={isRemoving}>{text.keep}</AlertDialogCancel>
              <AlertDialogAction
                severity="critical"
                confirmLoading={isRemoving}
                loadingLabel={text.removing}
                onConfirm={(): void => void remove(asked)}
              >
                {text.removeConfirm}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </AccountSection>
  );
}
