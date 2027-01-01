import { Button } from "@repo/ui/components/button";
import { DataTable, type GridQueryPort, type GridState } from "@repo/ui/components/data-table";
import { FileText } from "lucide-react";
import * as React from "react";
import { z } from "zod";

import { DataTableFrame } from "./data-table-frame";
import { DOCUMENT_SECTIONS, getSectionId, SECTION_COLUMN_DEFS, type DocumentSection } from "./data-table-sample";

const viewSchema = z.enum(["loading", "refreshing", "empty", "error", "ready"]);
type View = z.output<typeof viewSchema>;

const VIEW_LABELS: Readonly<Record<View, string>> = {
  loading: "First load",
  refreshing: "Refreshing",
  empty: "Empty",
  error: "Error",
  ready: "Ready",
};

const SHOWN_SECTION_COUNT = 5;
const SECTIONS: readonly DocumentSection[] = DOCUMENT_SECTIONS.slice(0, SHOWN_SECTION_COUNT);

const CAPABILITIES: GridQueryPort<DocumentSection>["capabilities"] = {
  sorting: false,
  filtering: false,
  search: false,
  grouping: false,
  totals: true,
};

/** A read port that answers at once with `rows`. */
function answering(rows: readonly DocumentSection[]): GridQueryPort<DocumentSection> {
  return {
    capabilities: CAPABILITIES,
    load: async () => ({ ok: true, value: { rows, total: rows.length, nextCursor: null } }),
  };
}

/** A read port whose load is still on its way: it settles only when the table cancels it. */
const WAITING: GridQueryPort<DocumentSection> = {
  capabilities: CAPABILITIES,
  load: (_query, { signal }) =>
    new Promise((resolve): void => {
      signal?.addEventListener("abort", (): void => {
        resolve({ ok: false, error: { code: "unavailable", message: "" } });
      });
    }),
};

const READY = answering(SECTIONS);
const EMPTY = answering([]);

/**
 * A server that answers the first query at once and is still working on the next one: a reader sorted by target, and
 * the rows of the last answer stay on screen, marked as earlier results, until the new ones arrive.
 */
const REFRESHING: GridQueryPort<DocumentSection> = {
  capabilities: CAPABILITIES,
  load: (query, options) => (query.sorting.length === 0 ? READY.load(query, options) : WAITING.load(query, options)),
};

/** The sort the Refreshing view asks for once its first answer is in. */
const BY_TARGET: GridState["sorting"] = [{ id: "target", desc: true }];
const UNSORTED: GridState["sorting"] = [];

/**
 * A read port that fails, as a server that is down does. "Try again" loads again: the second time the server is back,
 * so the rows arrive and `onRecover` moves the buttons to Ready.
 */
function failingOnce(onRecover: () => void): GridQueryPort<DocumentSection> {
  let calls = 0;
  return {
    capabilities: CAPABILITIES,
    load: async () => {
      calls += 1;
      if (calls === 1) return { ok: false, error: { code: "unavailable", message: "The sections could not be loaded." } };
      onRecover();
      return { ok: true, value: { rows: SECTIONS, total: SECTIONS.length, nextCursor: null } };
    },
  };
}

interface ViewButtonProps {
  readonly view: View;
  readonly active: boolean;
  readonly onChoose: (view: View) => void;
}

/** One state button; it reports its own view, so the heading binds one stable handler and needs no parsing back. */
function ViewButton({ view, active, onChoose }: ViewButtonProps): React.JSX.Element {
  const handleClick = React.useCallback((): void => {
    onChoose(view);
  }, [onChoose, view]);

  return (
    <Button size="sm" variant={active ? "default" : "outline"} aria-pressed={active} onClick={handleClick}>
      {VIEW_LABELS[view]}
    </Button>
  );
}

/** What the table shows when it has no rows at all: what is missing, and the next step. */
function NoSections({ onAdd }: { readonly onAdd: () => void }): React.JSX.Element {
  return (
    <div className="flex flex-col items-center gap-2 py-6 text-center">
      <FileText aria-hidden="true" className="size-6 text-muted-foreground" />
      <p className="font-medium">No sections yet</p>
      <p className="text-sm text-muted-foreground">Add the first section to start the proposal.</p>
      <Button size="sm" variant="outline" onClick={onAdd}>
        Add section
      </Button>
    </div>
  );
}

/**
 * The states a server table moves through, picked by the buttons in the heading. The rows come from a read port
 * (`source`), and the table shows where its last load stands: a spinner before the first answer, the old rows while a
 * new query is out, your own empty message, and an error with "Try again". Each view mounts its own table, as a new
 * page would.
 */
export function DataTable15Example(): React.JSX.Element {
  const [view, setView] = React.useState<View>("loading");
  // Refreshing needs rows to keep: its first query is answered, then a sorted one goes out and stays out.
  const [refreshSorted, setRefreshSorted] = React.useState(false);

  const showReady = React.useCallback((): void => {
    setView("ready");
  }, []);

  const choose = React.useCallback((next: View): void => {
    setRefreshSorted(false);
    setView(next);
  }, []);

  React.useEffect((): (() => void) | undefined => {
    if (view !== "refreshing" || refreshSorted) return undefined;
    // In a later task, after the first rows have arrived.
    const timer = setTimeout((): void => {
      setRefreshSorted(true);
    }, 0);
    return (): void => clearTimeout(timer);
  }, [view, refreshSorted]);

  const source = React.useMemo((): GridQueryPort<DocumentSection> => {
    switch (view) {
      case "loading":
        return WAITING;
      case "refreshing":
        return REFRESHING;
      case "empty":
        return EMPTY;
      case "error":
        return failingOnce(showReady);
      case "ready":
        return READY;
    }
  }, [view, showReady]);

  return (
    <DataTableFrame
      title="Proposal sections"
      actions={viewSchema.options.map((option) => (
        <ViewButton key={option} view={option} active={option === view} onChoose={choose} />
      ))}
    >
      <DataTable
        key={view}
        source={source}
        sorting={view === "refreshing" && refreshSorted ? BY_TARGET : UNSORTED}
        columns={SECTION_COLUMN_DEFS}
        getRowId={getSectionId}
        aria-label="Proposal sections"
        emptyMessage={<NoSections onAdd={showReady} />}
      />
    </DataTableFrame>
  );
}
