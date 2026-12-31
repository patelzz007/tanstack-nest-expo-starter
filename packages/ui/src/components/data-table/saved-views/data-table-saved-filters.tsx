"use client";

// The saved-filter menu (#51, FIL-016): the person's named filters on this grid ("Overdue in APAC"), by name. Picking
// one applies its filter and search in one step; the one that matches what the table filters now is marked, whatever
// changed the filter. "Save the current filter" keeps the table's filter and search under a name (unavailable, and
// saying why, while nothing is filtered); the marked one can be renamed or deleted after asking. A refused command says
// why in words: beside the name field, or in a notice under the trigger with "try again".

import type { SavedFilterCommand, SavedFilterEntry, SavedFiltersService } from "@repo/ui-kit-logic";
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
  resolveSavedFiltersLabels,
  type SavedFilterFailure,
  type SavedFiltersLabels,
  type SavedFiltersLabelsOverrides,
} from "@repo/ui/internal/data-grid/features/saved-views/saved-views-labels";
import { type GridFilterAndSearch, useSavedFilters } from "@repo/ui/internal/data-grid/features/saved-views/use-saved-filters";
import { TOOLBAR_MENU_TRIGGER_CLASS_NAME } from "@repo/ui/internal/data-table/shared";
import { ListFilter } from "lucide-react";
import * as React from "react";

import {
  SavedDeleteDialog,
  type SavedDeleteRequest,
  type SavedFailure,
  SavedNameDialog,
  type SavedNameRequest,
  SavedStatus,
} from "./saved-item-dialogs";

/** The props of `DataTableSavedFilters`. */
export interface DataTableSavedFiltersProps {
  /** The person's saved filters on this grid; `useSavedFiltersService` makes one over `localStorage`. */
  readonly service: SavedFiltersService;
  /** The table's filter tree and search now: what "save" keeps. */
  readonly current: GridFilterAndSearch;
  /** Applies a saved filter's filter and search to the table. */
  readonly onApply: (filter: SavedFilterEntry) => void;
  readonly labels?: SavedFiltersLabelsOverrides;
  /** The locale the filters are sorted in. */
  readonly locale?: string;
}

/** A refusal in words; `already-saved` names the filter that matches. */
function failureMessage(
  error: SavedFilterFailure,
  existingId: string | undefined,
  filters: readonly SavedFilterEntry[],
  labels: SavedFiltersLabels,
): string {
  const existing = filters.find((entry) => entry.id === existingId);
  return error === "already-saved" && existing !== undefined ? labels.alreadySaved(existing.name) : labels.errors[error];
}

/** The saved-filter menu. */
export function DataTableSavedFilters(props: DataTableSavedFiltersProps): React.JSX.Element {
  const labels = React.useMemo(() => resolveSavedFiltersLabels(props.labels), [props.labels]);
  const state = useSavedFilters(props.service, props.current, props.locale);
  const [naming, setNaming] = React.useState<SavedNameRequest | null>(null);
  const [deleting, setDeleting] = React.useState<SavedDeleteRequest | null>(null);
  const [failure, setFailure] = React.useState<SavedFailure | null>(null);
  const [announcement, setAnnouncement] = React.useState("");
  const { active } = state;
  const nothingToSave = props.current.filter === null && props.current.search.trim().length === 0;

  /** Deletes a saved filter; a refusal becomes the notice, with "try again" when that can help. */
  const deleteFilter = async (entry: SavedFilterEntry): Promise<void> => {
    const result = await state.run({ type: "delete-saved-filter", filterId: entry.id });
    if (result.ok) {
      setFailure(null);
      setAnnouncement(labels.deleted(entry.name));
      return;
    }
    const retry = (): void => void deleteFilter(entry);
    setFailure({
      message: failureMessage(result.error, undefined, state.filters, labels),
      retry: result.error === "unsupported-version" ? null : retry,
    });
  };

  /** Applies a filter picked from the list. */
  const applyFilter = (filterId: string): void => {
    for (const entry of state.filters) {
      if (entry.id === filterId) {
        props.onApply(entry);
        setFailure(null);
        setAnnouncement(labels.applied(entry.name));
      }
    }
  };

  /** A name dialog that runs `commandOf` the typed name: the reason it was refused, or `null` once saved. */
  const nameRequest = (title: string, name: string, commandOf: (name: string) => SavedFilterCommand): SavedNameRequest => ({
    title,
    name,
    submit: async (typed: string): Promise<string | null> => {
      const result = await state.run(commandOf(typed));
      if (!result.ok) return failureMessage(result.error, result.existingId, state.filters, labels);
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
              <ListFilter className="size-4" aria-hidden="true" />
              <span>{labels.trigger}</span>
              {active === null ? null : <Badge variant="primary-light">{active.name}</Badge>}
            </Button>
          }
        />
        <DropdownMenuContent align="start" className="min-w-64">
          <DropdownMenuGroup>
            <DropdownMenuLabel>{labels.heading}</DropdownMenuLabel>
            {state.status === "ready" && state.filters.length === 0 ? (
              <DropdownMenuItem disabled>{labels.empty}</DropdownMenuItem>
            ) : null}
            <DropdownMenuRadioGroup value={active?.id ?? ""} onValueChange={applyFilter}>
              {state.filters.map((entry) => (
                <DropdownMenuRadioItem key={entry.id} value={entry.id}>
                  <span className="flex-1 truncate">{entry.name}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem
              disabled={nothingToSave}
              onClick={(): void =>
                setNaming(
                  nameRequest(labels.createTitle, "", (name) => ({
                    type: "save-saved-filter",
                    name,
                    filter: props.current.filter,
                    search: props.current.search,
                  })),
                )
              }
            >
              <span className="flex flex-col">
                <span>{labels.create}</span>
                {nothingToSave ? <span className="text-xs text-muted-foreground">{labels.nothingToSave}</span> : null}
              </span>
            </DropdownMenuItem>
            {active === null ? null : (
              <>
                <DropdownMenuItem
                  onClick={(): void =>
                    setNaming(
                      nameRequest(labels.renameTitle, active.name, (name) => ({
                        type: "rename-saved-filter",
                        filterId: active.id,
                        name,
                      })),
                    )
                  }
                >
                  {labels.rename(active.name)}
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant="destructive"
                  onClick={(): void =>
                    setDeleting({
                      title: labels.deleteTitle(active.name),
                      description: labels.deleteDescription,
                      confirm: labels.deleteConfirm,
                      cancel: labels.cancel,
                      run: (): void => void deleteFilter(active),
                    })
                  }
                >
                  {labels.delete(active.name)}
                </DropdownMenuItem>
              </>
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
