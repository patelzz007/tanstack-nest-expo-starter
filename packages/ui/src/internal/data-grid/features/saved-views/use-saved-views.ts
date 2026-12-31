"use client";

// The saved-view picker's state, over the saved-views service (answer 36): the list, read after mount and again after
// every command, and the view the grid shows. Nothing here stores views: every change is a command the service runs,
// and the list is the service's read model. The view the grid opens with is applied once, after mount, unless the grid
// already shows a view, so the server render and the hydrating render show the same grid.

import {
  type SavedView,
  type SavedViewCommand,
  type SavedViewCommandResult,
  SavedViewSnapshotSchema,
  type SavedViewSnapshot,
  type SavedViewsService,
  type SavedViewSummary,
} from "@repo/ui-kit-logic";
import * as React from "react";

/** The options of `useSavedViews`. */
export interface UseSavedViewsOptions {
  readonly service: SavedViewsService;
  /** What the grid shows now: what "save" keeps and what "changed" is measured against. */
  readonly snapshot: SavedViewSnapshot;
  /** Shows a view's arrangement in the grid. */
  readonly onApply: (view: SavedView) => void;
  /** The view the grid already shows, such as the preferences' `viewId`; the default view is then not applied. */
  readonly activeViewId?: string | null;
  /** Whether the view the grid opens with is applied after mount. `true` by default. */
  readonly applyDefault?: boolean;
  /** The locale the list is sorted in for display; the runtime's by default. */
  readonly locale?: string;
}

/** The picker's state and what it can do. */
export interface SavedViewsState {
  /** `loading` until the first list arrives. */
  readonly status: "loading" | "ready";
  /** The views, by name for display. */
  readonly views: readonly SavedViewSummary[];
  /** The view the grid shows, or `null`. */
  readonly active: SavedView | null;
  /** Whether the grid no longer shows exactly the active view. */
  readonly changed: boolean;
  /** Shows a view: reads it, applies it and makes it the active one. `null` when it no longer exists. */
  apply(viewId: string): Promise<SavedView | null>;
  /** Runs a command, then reads the list (and the active view) again. */
  run(command: SavedViewCommand): Promise<SavedViewCommandResult>;
}

/** A snapshot as text in the schema's own key order, so two snapshots of one arrangement compare equal. */
function snapshotKey(snapshot: SavedViewSnapshot): string {
  const parsed = SavedViewSnapshotSchema.safeParse(snapshot);
  return JSON.stringify(parsed.success ? parsed.data : snapshot);
}

/** The picker's state over the service. */
export function useSavedViews(options: UseSavedViewsOptions): SavedViewsState {
  const { service, snapshot, applyDefault = true, locale } = options;
  const [views, setViews] = React.useState<readonly SavedViewSummary[] | null>(null);
  const [active, setActive] = React.useState<SavedView | null>(null);
  // The latest callbacks and values, read by the effect and the commands without making them re-run.
  const latest = React.useRef({ onApply: options.onApply, activeViewId: options.activeViewId ?? null, applyDefault });
  React.useEffect(() => {
    latest.current = { onApply: options.onApply, activeViewId: options.activeViewId ?? null, applyDefault };
  });

  const collator = React.useMemo(() => new Intl.Collator(locale, { sensitivity: "base", numeric: true }), [locale]);

  /** Reads the list again, and the active view, which a command may have renamed, changed or deleted. */
  const reload = React.useCallback(
    async (activeId: string | null): Promise<void> => {
      const [list, current] = await Promise.all([service.list(), activeId === null ? null : service.get(activeId)]);
      setViews(list.toSorted((left, right) => collator.compare(left.name, right.name)));
      setActive(current);
    },
    [service, collator],
  );

  React.useEffect(() => {
    let alive = true;
    const { activeViewId, applyDefault: opensDefault } = latest.current;
    void (async (): Promise<void> => {
      const opening = activeViewId === null && opensDefault ? await service.getDefault() : null;
      if (!alive) return;
      if (opening !== null) latest.current.onApply(opening);
      await reload(opening?.id ?? activeViewId);
    })();
    return (): void => {
      alive = false;
    };
  }, [service, reload]);

  const activeId = active?.id ?? null;
  const apply = async (viewId: string): Promise<SavedView | null> => {
    const view = await service.get(viewId);
    if (view !== null) latest.current.onApply(view);
    await reload(view === null ? activeId : view.id);
    return view;
  };

  const run = async (command: SavedViewCommand): Promise<SavedViewCommandResult> => {
    const result = await service.execute(command);
    // A new view (created or duplicated) becomes the active one: the grid already shows its arrangement.
    const creates = command.type === "create-saved-view" || command.type === "duplicate-saved-view";
    await reload(result.ok && creates ? result.viewId : activeId);
    return result;
  };

  const changed = active !== null && snapshotKey(active.snapshot) !== snapshotKey(snapshot);
  return { status: views === null ? "loading" : "ready", views: views ?? [], active, changed, apply, run };
}
