"use client";

// Tree rows on a server (#51, decision D3): a read port whose pages carry tree nodes (`GridPage.tree`) answers one level
// at a time. The top level is the grid's own page; each open parent's children are read through the same port with
// its id as the query's `parentId` and the rest of the query as it is, so the server filters, searches and sorts every
// level alike. A parent shows its toggle by its child count before its children are read, and says whether they are
// loading or failed (with a retry) until they come. Children already read stay on screen, stale, while a newer read
// of them is on its way (a new filter, or the top level read again after a change), so a refresh never blanks a branch;
// children the port already holds (`peek`) show at once while they are read again, through its cache.

import type { GridPage, GridQuery, GridTreeNode, GridTreeQuery } from "@repo/contracts";
import { GRID_MAX_PAGE_SIZE } from "@repo/contracts";
import type { GridQueryPort } from "@repo/ui-kit-logic";
import * as React from "react";
import { z } from "zod";

import type { GridState } from "../grid-state";

/** How far the children of one open parent are. */
export interface GridTreeLoad {
  readonly status: "loading" | "ready" | "error";
  /** Why the read failed, when `status` is `error`; empty when the port gave no reason. */
  readonly error: string | null;
  /** Reads the children again. */
  retry(): void;
}

/** What the grid knows of its tree rows on a server. */
export interface GridTreeStatus {
  /** A row's node: its child count and whether it matched; `null` for a row the pages did not describe. */
  nodeOf(rowId: string): GridTreeNode | null;
  /** The read of an open parent's children; `null` for a row that is closed or has none. */
  loadOf(rowId: string): GridTreeLoad | null;
}

/** The rows a server tree gives the table, and what it knows of them; `tree` is `null` when the rows form no tree. */
export interface GridTreeRows<TRow> {
  /** The top level: a new array whenever a level under it changes, so the table reads the tree again. */
  readonly rows: readonly TRow[];
  readonly getSubRows: ((row: TRow) => readonly TRow[]) | undefined;
  readonly getRowCanExpand: ((rowId: string) => boolean) | undefined;
  readonly tree: GridTreeStatus | null;
}

/** The answer to one read of a parent's children. */
type ChildAnswer<TRow> = { readonly ok: true; readonly page: GridPage<TRow> } | { readonly ok: false; readonly error: string };

/** One open parent whose children are to be read. */
interface WantedLevel {
  readonly parentId: string;
  /** The read, and which read of it: the query, the top level's read it follows, and the retries. */
  readonly key: string;
  readonly query: GridTreeQuery;
}

/** The keys of the reads wanted, as the effect that starts them is told them. */
const WantedKeysSchema = z.array(z.string());

/** The query of one parent's children: the grid's own, of that level, in one page. */
function levelQuery(query: GridQuery, parentId: string): GridTreeQuery {
  return { ...query, pagination: { kind: "offset", pageIndex: 0, pageSize: GRID_MAX_PAGE_SIZE }, parentId };
}

/** Whether a row is open in the expanded state. */
function isOpen(expanded: GridState["expanded"], rowId: string): boolean {
  return expanded === true || expanded[rowId] === true;
}

/** The nodes of a page by row id. */
function nodesOf<TRow>(
  rows: readonly TRow[],
  nodes: readonly GridTreeNode[],
  getRowId: (row: TRow, index: number) => string,
): ReadonlyMap<string, GridTreeNode> {
  return new Map(
    rows.flatMap((row: TRow, index: number): [string, GridTreeNode][] => {
      const node = nodes.at(index);
      return node === undefined ? [] : [[getRowId(row, index), node]];
    }),
  );
}

/** Whether two pages hold the same rows, one by one: a port may build a new page for the same rows. */
function samePage<TRow>(shown: GridPage<TRow> | undefined, page: GridPage<TRow>): boolean {
  return (
    shown !== undefined &&
    shown.rows.length === page.rows.length &&
    shown.rows.every((row: TRow, index: number): boolean => row === page.rows.at(index))
  );
}

/**
 * The top level's read, counted: a new read of the same rows (a refresh) reads the open branches again. Only a tree's
 * pages are counted (`null` otherwise): rows that form no tree may be a new empty list on every render.
 */
function useTopRead<TRow>(rows: readonly TRow[] | null): number {
  const [seen, setSeen] = React.useState({ rows, read: 0 });
  if (rows !== null && seen.rows !== rows) setSeen({ rows, read: seen.read + 1 });
  return rows === null || seen.rows === rows ? seen.read : seen.read + 1;
}

/**
 * The rows of a server tree: the top page, and the children of every open parent, read through `source` once each
 * (again after a retry, a new query, or a new read of the top level). With a top page that carries no nodes it gives
 * the rows as they are, and reads nothing.
 */
export function useTreeSource<TRow>(
  source: GridQueryPort<TRow> | undefined,
  query: GridQuery,
  top: { readonly rows: readonly TRow[]; readonly tree: readonly GridTreeNode[] | null },
  expanded: GridState["expanded"],
  getRowId: (row: TRow, index: number) => string,
): GridTreeRows<TRow> {
  const [answers, setAnswers] = React.useState<ReadonlyMap<string, ChildAnswer<TRow>>>(new Map());
  const [attempts, setAttempts] = React.useState<ReadonlyMap<string, number>>(new Map());
  const [shown, setShown] = React.useState<ReadonlyMap<string, GridPage<TRow>>>(new Map());
  const read = useTopRead(top.tree === null ? null : top.rows);

  // The open parents, walked down from the top level through the children already read.
  const nodes = new Map(top.tree === null ? [] : nodesOf(top.rows, top.tree, getRowId));
  const wanted: WantedLevel[] = [];
  const pages = new Map<string, GridPage<TRow>>();
  const loads = new Map<string, GridTreeLoad>();
  const queue = [...nodes];
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    const [parentId, { childCount }] = next;
    if (childCount === 0 || !isOpen(expanded, parentId) || loads.has(parentId)) continue;
    const levelOf = levelQuery(query, parentId);
    const key = JSON.stringify([levelOf, read, attempts.get(parentId) ?? 0]);
    wanted.push({ parentId, key, query: levelOf });
    const peeked = source?.peek?.(levelOf) ?? null;
    const answer: ChildAnswer<TRow> | null = answers.get(key) ?? (peeked === null ? null : { ok: true, page: peeked });
    const retry = (): void => setAttempts((previous) => new Map(previous).set(parentId, (previous.get(parentId) ?? 0) + 1));
    loads.set(parentId, {
      status: answer === null ? "loading" : answer.ok ? "ready" : "error",
      error: answer === null || answer.ok ? null : answer.error,
      retry,
    });
    const page = answer?.ok === true ? answer.page : shown.get(parentId);
    if (page === undefined) continue;
    pages.set(parentId, page);
    for (const entry of nodesOf(page.rows, page.tree ?? [], getRowId)) {
      nodes.set(...entry);
      queue.push(entry);
    }
  }

  // A page read is kept as the one shown for its parent, so a newer read of it shows these rows until it comes.
  const fresh = [...pages].filter(([parentId, page]): boolean => !samePage(shown.get(parentId), page));
  if (fresh.length > 0) setShown((previous) => new Map([...previous, ...fresh]));

  // The reads go out after the render: each wanted level once, and a level no longer wanted is cancelled.
  const latest = React.useRef(wanted);
  const flights = React.useRef(new Map<string, AbortController>());
  const wantedKey = JSON.stringify(wanted.map(({ key }: WantedLevel): string => key));
  React.useEffect((): void => {
    latest.current = wanted;
  });
  React.useEffect((): void => {
    // `answers` only skips what is answered: a read that settles starts none, and the others keep going.
    const levels = latest.current;
    const inFlight = flights.current;
    // The reads wanted now, by key: the levels themselves come from the render that wanted them.
    const keys = new Set(WantedKeysSchema.parse(JSON.parse(wantedKey)));
    for (const [key, controller] of inFlight) {
      if (keys.has(key)) continue;
      controller.abort();
      inFlight.delete(key);
    }
    if (source === undefined) return;
    for (const { key, query: levelOf } of levels) {
      if (inFlight.has(key) || answers.has(key)) continue;
      const controller = new AbortController();
      inFlight.set(key, controller);
      /** Keeps the answer, unless the read was cancelled. */
      const settle = (answer: ChildAnswer<TRow>): void => {
        if (controller.signal.aborted) return;
        inFlight.delete(key);
        setAnswers((previous) => new Map(previous).set(key, answer));
      };
      void source.load(levelOf, { signal: controller.signal }).then(
        (result): void => settle(result.ok ? { ok: true, page: result.value } : { ok: false, error: result.error.message }),
        (): void => settle({ ok: false, error: "" }),
      );
    }
  }, [source, wantedKey, answers, latest, flights]);
  React.useEffect((): (() => void) => {
    const inFlight = flights.current;
    return (): void => {
      for (const controller of inFlight.values()) controller.abort();
      inFlight.clear();
    };
  }, [flights]);

  // The top level as a new array whenever a branch changes (a read, a status, a newer page), kept while nothing does.
  const signature = JSON.stringify([
    wantedKey,
    [...loads.values()].map(({ status }: GridTreeLoad): string => status),
    [...pages.keys()],
  ]);
  // A newer page of a branch (its read after the rows its port held) is a new `shown`, so it is drawn too.
  const [held, setHeld] = React.useState({ top: top.rows, signature, shown, rows: top.rows });
  if (top.tree === null) return { rows: top.rows, getSubRows: undefined, getRowCanExpand: undefined, tree: null };
  const current =
    held.top === top.rows && held.signature === signature && held.shown === shown
      ? held
      : { top: top.rows, signature, shown, rows: [...top.rows] };
  if (current !== held) setHeld(current);
  return {
    rows: current.rows,
    getSubRows: (row: TRow): readonly TRow[] => pages.get(getRowId(row, 0))?.rows ?? [],
    getRowCanExpand: (rowId: string): boolean => (nodes.get(rowId)?.childCount ?? 0) > 0,
    tree: {
      nodeOf: (rowId: string): GridTreeNode | null => nodes.get(rowId) ?? null,
      loadOf: (rowId: string): GridTreeLoad | null => loads.get(rowId) ?? null,
    },
  };
}
