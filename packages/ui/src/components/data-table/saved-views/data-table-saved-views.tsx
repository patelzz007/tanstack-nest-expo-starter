"use client";

// The saved-view picker (#51, answer 36): a toolbar menu of the person's views, by name, with the view the table opens
// with marked. Picking one shows it. Below the list are the actions: save what the table shows as a new view, and for
// the view shown, save the changes made since, rename, duplicate, open the table with it (or stop), and delete after
// asking. Every action is a command on the saved-views service; a refused one says why in words and how to recover,
// in the name dialog beside the field or in a notice under the trigger with "try again". The picker keeps no views:
// the table hands it what it shows now (`snapshot`) and hears which view to show (`onApply`).

import type { SavedView, SavedViewCommand, SavedViewSnapshot, SavedViewsService } from "@repo/ui-kit-logic";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import {
  resolveSavedViewsLabels,
  type SavedViewsLabels,
  type SavedViewsLabelsOverrides,
} from "@repo/ui/internal/data-grid/features/saved-views/saved-views-labels";
import { useSavedViews } from "@repo/ui/internal/data-grid/features/saved-views/use-saved-views";
import { TOOLBAR_MENU_TRIGGER_CLASS_NAME } from "@repo/ui/internal/data-table/shared";
import { Bookmark } from "lucide-react";
import * as React from "react";

import {
  SavedDeleteDialog,
  type SavedDeleteRequest,
  type SavedFailure,
  SavedNameDialog,
  type SavedNameRequest,
  SavedStatus,
} from "./saved-item-dialogs";

/** The props of `DataTableSavedViews`. */
export interface DataTableSavedViewsProps {
  /** The person's saved views on this grid; `useSavedViewsService` makes one over `localStorage`. */
  readonly service: SavedViewsService;
  /** What the table shows now: what a new view keeps, and what "changed" is measured against. */
  readonly snapshot: SavedViewSnapshot;
  /** Shows a view's arrangement in the table. */
  readonly onApply: (view: SavedView) => void;
  /** The view the table already shows, such as its preferences' `viewId`. */
  readonly activeViewId?: string | null;
  /** Whether the view the table opens with is shown after mount. `true` by default. */
  readonly applyDefault?: boolean;
  readonly labels?: SavedViewsLabelsOverrides;
  /** The locale the views are sorted in. */
  readonly locale?: string;
}

/** The saved-view picker. */
export function DataTableSavedViews(props: DataTableSavedViewsProps): React.JSX.Element {
  const labels = React.useMemo(() => resolveSavedViewsLabels(props.labels), [props.labels]);
  const state = useSavedViews({
    service: props.service,
    snapshot: props.snapshot,
    onApply: props.onApply,
    activeViewId: props.activeViewId ?? null,
    applyDefault: props.applyDefault ?? true,
    ...(props.locale === undefined ? {} : { locale: props.locale }),
  });
  const [naming, setNaming] = React.useState<SavedNameRequest | null>(null);
  const [deleting, setDeleting] = React.useState<SavedDeleteRequest | null>(null);
  const [failure, setFailure] = React.useState<SavedFailure | null>(null);
  const [announcement, setAnnouncement] = React.useState("");
  const { active } = state;

  /** Runs a command from a menu item; a refusal becomes the notice, with "try again" when that can help. */
  const runFromMenu = async (command: SavedViewCommand, done: string): Promise<void> => {
    const result = await state.run(command);
    if (result.ok) {
      setFailure(null);
      setAnnouncement(done);
      return;
    }
    const retry = (): void => void runFromMenu(command, done);
    setFailure({ message: labels.errors[result.error], retry: result.error === "unsupported-version" ? null : retry });
  };

  /** Shows a view picked from the list; one deleted elsewhere since says so. */
  const applyView = async (viewId: string): Promise<void> => {
    const view = await state.apply(viewId);
    setFailure(view === null ? { message: labels.errors["not-found"], retry: null } : null);
    if (view !== null) setAnnouncement(labels.applied(view.name));
  };

  /** A name dialog that runs `commandOf` the typed name: the reason it was refused, or `null` once saved. */
  const nameRequest = (title: string, name: string, commandOf: (name: string) => SavedViewCommand): SavedNameRequest => ({
    title,
    name,
    submit: async (typed: string): Promise<string | null> => {
      const result = await state.run(commandOf(typed));
      if (!result.ok) return labels.errors[result.error];
      setFailure(null);
      setAnnouncement(labels.saved(typed.trim()));
      return null;
    },
  });

  return (
    <div className="flex flex-col">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="outline" className={TOOLBAR_MENU_TRIGGER_CLASS_NAME}>
              <Bookmark className="size-4" aria-hidden="true" />
              <span>{active === null ? labels.trigger : labels.triggerWithView(active.name)}</span>
              {state.changed ? (
                <Badge variant="warning-light">
                  <span className="sr-only">, </span>
                  {labels.changedBadge}
                </Badge>
              ) : null}
            </Button>
          }
        />
        <DropdownMenuContent align="start" className="min-w-64">
          <DropdownMenuGroup>
            <DropdownMenuLabel>{labels.heading}</DropdownMenuLabel>
            {state.status === "ready" && state.views.length === 0 ? (
              <DropdownMenuItem disabled>{labels.empty}</DropdownMenuItem>
            ) : null}
            <DropdownMenuRadioGroup value={active?.id ?? ""} onValueChange={(value: string): void => void applyView(value)}>
              {state.views.map((view) => (
                <DropdownMenuRadioItem key={view.id} value={view.id}>
                  <span className="flex-1 truncate">{view.name}</span>
                  {view.isDefault ? (
                    <Badge variant="outline">
                      <span className="sr-only">, </span>
                      {labels.defaultBadge}
                    </Badge>
                  ) : null}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem
              onClick={(): void =>
                setNaming(
                  nameRequest(labels.createTitle, "", (name) => ({ type: "create-saved-view", name, snapshot: props.snapshot })),
                )
              }
            >
              {labels.create}
            </DropdownMenuItem>
            {active === null ? null : (
              <ActiveViewItems
                active={active}
                isDefault={state.views.some((view) => view.isDefault && view.id === active.id)}
                changed={state.changed}
                labels={labels}
                onRun={(command, done): void => void runFromMenu(command, done)}
                onUpdate={(): void =>
                  void runFromMenu(
                    { type: "update-saved-view", viewId: active.id, snapshot: props.snapshot },
                    labels.saved(active.name),
                  )
                }
                onRename={(): void =>
                  setNaming(
                    nameRequest(labels.renameTitle, active.name, (name) => ({
                      type: "rename-saved-view",
                      viewId: active.id,
                      name,
                    })),
                  )
                }
                onDuplicate={(): void =>
                  setNaming(
                    nameRequest(labels.duplicateTitle, labels.copyName(active.name), (name) => ({
                      type: "duplicate-saved-view",
                      viewId: active.id,
                      name,
                    })),
                  )
                }
                onDelete={(): void =>
                  setDeleting({
                    title: labels.deleteTitle(active.name),
                    description: labels.deleteDescription,
                    confirm: labels.deleteConfirm,
                    cancel: labels.cancel,
                    run: (): void =>
                      void runFromMenu({ type: "delete-saved-view", viewId: active.id }, labels.deleted(active.name)),
                  })
                }
              />
            )}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <SavedStatus
        failure={failure}
        announcement={announcement}
        retryLabel={labels.retry}
        dismissLabel={labels.dismiss}
        onDismiss={(): void => setFailure(null)}
      />
      <SavedNameDialog
        request={naming}
        copy={{ nameLabel: labels.nameLabel, nameHint: labels.nameHint, save: labels.save, cancel: labels.cancel }}
        onClose={(): void => setNaming(null)}
      />
      <SavedDeleteDialog request={deleting} onClose={(): void => setDeleting(null)} />
    </div>
  );
}

/** The actions on the view the table shows. */
function ActiveViewItems({
  active,
  isDefault,
  changed,
  labels,
  onRun,
  onUpdate,
  onRename,
  onDuplicate,
  onDelete,
}: {
  readonly active: SavedView;
  readonly isDefault: boolean;
  readonly changed: boolean;
  readonly labels: SavedViewsLabels;
  readonly onRun: (command: SavedViewCommand, done: string) => void;
  readonly onUpdate: () => void;
  readonly onRename: () => void;
  readonly onDuplicate: () => void;
  readonly onDelete: () => void;
}): React.JSX.Element {
  const defaultLabel = isDefault ? labels.clearDefault(active.name) : labels.setDefault(active.name);
  return (
    <>
      <DropdownMenuItem disabled={!changed} onClick={onUpdate}>
        {labels.update(active.name)}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={onRename}>{labels.rename(active.name)}</DropdownMenuItem>
      <DropdownMenuItem onClick={onDuplicate}>{labels.duplicate(active.name)}</DropdownMenuItem>
      <DropdownMenuItem
        onClick={(): void => onRun({ type: "set-default-saved-view", viewId: isDefault ? null : active.id }, defaultLabel)}
      >
        {defaultLabel}
      </DropdownMenuItem>
      <DropdownMenuItem variant="destructive" onClick={onDelete}>
        {labels.delete(active.name)}
      </DropdownMenuItem>
    </>
  );
}
