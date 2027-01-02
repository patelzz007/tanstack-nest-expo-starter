"use client";

// The parts the saved-view picker and the saved-filter menu share: the dialog that asks for a name (creating,
// renaming, duplicating) and shows why a name was refused beside the field; the confirmation before a delete; and the
// notice that a command failed, with a way to try it again. None of them keeps anything: each is handed a request,
// made when the person opened it, that says what to show and what to run.

import { Alert, AlertAction, AlertDescription } from "@repo/ui/components/alert";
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
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@repo/ui/components/dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import * as React from "react";

/** The copy every name dialog shares. */
export interface SavedNameDialogCopy {
  readonly nameLabel: string;
  readonly nameHint: string;
  readonly save: string;
  readonly cancel: string;
}

/** One opening of the name dialog: its title, the name it opens with, and what saving runs. */
export interface SavedNameRequest {
  readonly title: string;
  readonly name: string;
  /** Saves under the name: resolves to why it was refused, shown beside the field, or `null` once it is saved. */
  readonly submit: (name: string) => Promise<string | null>;
}

/** The props of `SavedNameDialog`. */
export interface SavedNameDialogProps {
  /** The open request, or `null` while the dialog is closed. */
  readonly request: SavedNameRequest | null;
  readonly copy: SavedNameDialogCopy;
  readonly onClose: () => void;
}

/** A dialog that asks for a name, and stays open with the reason until the name is accepted. */
export function SavedNameDialog({ request, copy, onClose }: SavedNameDialogProps): React.JSX.Element {
  const fieldId = React.useId();
  const [name, setName] = React.useState(request?.name ?? "");
  const [problem, setProblem] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  // Each opening starts from the name it is given, with no reason shown.
  const [openedWith, setOpenedWith] = React.useState(request);
  if (openedWith !== request) {
    setOpenedWith(request);
    setName(request?.name ?? "");
    setProblem(null);
  }

  const submit = request?.submit;

  /** Saves the name, or shows why it was refused. */
  const save = async (run: SavedNameRequest["submit"]): Promise<void> => {
    setPending(true);
    const refusal = await run(name);
    setPending(false);
    setProblem(refusal);
    if (refusal === null) onClose();
  };

  return (
    <Dialog
      open={request !== null}
      // It has no trigger, so it only ever changes to closed: Escape, the corner button or Cancel.
      onOpenChange={onClose}
    >
      <DialogContent>
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={
            submit === undefined
              ? undefined
              : (event): void => {
                  event.preventDefault();
                  void save(submit);
                }
          }
        >
          <DialogHeader>
            <DialogTitle>{request?.title}</DialogTitle>
          </DialogHeader>
          <Field data-invalid={problem !== null}>
            <FieldLabel htmlFor={fieldId}>{copy.nameLabel}</FieldLabel>
            <Input
              id={fieldId}
              value={name}
              autoComplete="off"
              aria-invalid={problem !== null}
              aria-describedby={`${fieldId}-hint`}
              onChange={(event): void => setName(event.target.value)}
            />
            <FieldDescription id={`${fieldId}-hint`}>{copy.nameHint}</FieldDescription>
            <FieldError>{problem}</FieldError>
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {copy.cancel}
            </Button>
            <Button type="submit" disabled={pending}>
              {copy.save}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** One delete to confirm: what the dialog says, and the delete it runs. */
export interface SavedDeleteRequest {
  readonly title: string;
  readonly description: string;
  readonly confirm: string;
  readonly cancel: string;
  readonly run: () => void;
}

/** Asks before something saved is deleted for good. Open while a request is given. */
export function SavedDeleteDialog({
  request,
  onClose,
}: {
  readonly request: SavedDeleteRequest | null;
  readonly onClose: () => void;
}): React.JSX.Element {
  const run = request?.run;
  return (
    <AlertDialog
      open={request !== null}
      // It has no trigger, so it only ever changes to closed: Escape, the corner button or Cancel.
      onOpenChange={onClose}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{request?.title}</AlertDialogTitle>
          <AlertDialogDescription>{request?.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{request?.cancel}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={
              run === undefined
                ? undefined
                : (): void => {
                    onClose();
                    run();
                  }
            }
          >
            {request?.confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** A failed command, in words, with "try again" (the same command) and "dismiss". */
export interface SavedFailure {
  readonly message: string;
  /** Runs the command again; `null` when trying again cannot help (a view written by a newer app). */
  readonly retry: (() => void) | null;
}

/** The notice of a failed command, and the polite announcement of the last change. */
export function SavedStatus({
  failure,
  announcement,
  retryLabel,
  dismissLabel,
  onDismiss,
}: {
  readonly failure: SavedFailure | null;
  readonly announcement: string;
  readonly retryLabel: string;
  readonly dismissLabel: string;
  readonly onDismiss: () => void;
}): React.JSX.Element {
  return (
    <>
      <span role="status" aria-live="polite" className="sr-only">
        {announcement}
      </span>
      {failure === null ? null : (
        <Alert variant="destructive" className="mt-2">
          <AlertDescription>{failure.message}</AlertDescription>
          <AlertAction>
            {failure.retry === null ? null : (
              <Button size="sm" variant="outline" onClick={failure.retry}>
                {retryLabel}
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={onDismiss}>
              {dismissLabel}
            </Button>
          </AlertAction>
        </Alert>
      )}
    </>
  );
}
