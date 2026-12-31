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
import { AnalyticsPanel } from "@repo/ui/components/analytics-panel";
import { Button } from "@repo/ui/components/button";
import { toastMessage } from "@repo/ui/components/toast";
import { type JSX, useState } from "react";

import { useResetTodos } from "../application/admin-commands";

/** Says what there is after the reset. */
function reportReset({ total }: { readonly total: number }): void {
  toastMessage.success({ title: "The starting data is back", description: `There are ${total} todos, and the trash is empty.` });
}

/** Puts the starting data back, after asking. */
export function ResetTodos(): JSX.Element {
  const { run, isPending } = useResetTodos();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <AnalyticsPanel
      title="Start over"
      description="Puts the starting data back for everyone, takes off all locks and empties the trash."
    >
      <AlertDialog open={isOpen} onOpenChange={(open): void => setIsOpen(open)}>
        <AlertDialogTrigger render={<Button variant="outline" className="text-destructive" loading={isPending} />}>
          Reset the todos
        </AlertDialogTrigger>
        <AlertDialogContent severity="critical" size="sm" className="w-[calc(100%-2rem)]">
          <AlertDialogHeader align="start">
            <AlertDialogTitle>Reset the todos?</AlertDialogTitle>
            <AlertDialogDescription>
              Everything that was added or changed is lost for everyone, and so is the trash. This cannot be undone. The activity
              stays.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-5 max-sm:*:w-full">
            <AlertDialogCancel>Keep everything</AlertDialogCancel>
            <AlertDialogAction
              severity="critical"
              onConfirm={(): void => {
                run(reportReset);
                setIsOpen(false);
              }}
            >
              Reset
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AnalyticsPanel>
  );
}
