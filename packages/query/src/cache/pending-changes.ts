import type { JsonValue } from "@repo/contracts";
import { type InfiniteData, notifyManager, type QueryClient, type QueryKey } from "@tanstack/react-query";

import type { PageCursor } from "../queries/query-calls.js";
import { CacheEditor, type CachedQuery, type CachedState, writeData } from "./cache-editor.js";

/** Applies one change to the cached results. It runs again whenever the data under it changes, so it must be repeatable. */
export type CacheEdit = (cache: CacheEditor) => void;

/**
 * Shows changes before the server has confirmed them, and takes them back when it refuses.
 *
 * Restoring a snapshot, the usual way to undo, is wrong as soon as two changes are pending on one record: undoing the
 * first would also undo the second. Instead this keeps what the server last said for every result that a pending
 * change touches. When a change settles or new data arrives, the server's version is put back and the changes that are
 * still pending are applied to it again, in order. Screens see only the end result.
 *
 * An answer that was on its way while the server said something else may be older than that. So what the server says is
 * also kept for every result that is being fetched, and applied to the answer when it arrives.
 */
export class PendingChanges {
  /** By the id of the mutation. */
  private readonly edits = new Map<number, CacheEdit>();
  /** By the hash of the query key. A result without data exists only because a pending change made it. */
  private readonly serverStates = new Map<string, CachedState>();
  /** By the hash of the query key: what the server has said since the result was asked for, in order. */
  private readonly saidMeanwhile = new Map<string, CacheEdit[]>();
  /** The hashes of results whose answer will be out of date when it arrives. */
  private readonly outdated = new Set<string>();
  private readonly editor: CacheEditor;

  public constructor(private readonly client: QueryClient) {
    this.editor = new CacheEditor(client, (queryHash, state): void => {
      // Only the first time: after that the state is no longer the server's.
      if (!this.serverStates.has(queryHash)) this.serverStates.set(queryHash, state);
    });
  }

  /** Shows a change that has been made but not confirmed. */
  public add(mutationId: number, edit: CacheEdit): void {
    this.edits.set(mutationId, edit);
    notifyManager.batch((): void => edit(this.editor));
  }

  /** The server confirmed the change, so it becomes part of the server's version. */
  public confirm(mutationId: number): void {
    const edit = this.edits.get(mutationId);
    this.edits.delete(mutationId);
    if (edit !== undefined) this.writeServerData(edit);
  }

  /** The server refused the change, so it disappears. Changes made after it stay. */
  public reject(mutationId: number): void {
    if (this.edits.delete(mutationId)) this.rebuild();
  }

  /** Writes something the server has told us, such as an event of a stream, underneath the pending changes. */
  public writeServerData(edit: CacheEdit): void {
    for (const { queryHash } of this.client.getQueryCache().findAll({ fetchStatus: "fetching" })) {
      this.saidMeanwhile.set(queryHash, [...(this.saidMeanwhile.get(queryHash) ?? []), edit]);
    }
    this.rebuild((): void => edit(new CacheEditor(this.client)));
  }

  /**
   * Remembers which of these results are being fetched, because a change may have been made after the server read them.
   * They are fetched once more when they arrive, unless the fetch is replaced by a new one before that.
   */
  public outdateFetching(queryKey: QueryKey): void {
    for (const { queryHash } of this.client.getQueryCache().findAll({ queryKey, fetchStatus: "fetching" })) {
      this.outdated.add(queryHash);
    }
  }

  /** A result is asked for. Its answer will contain everything the server has said until now. */
  public onFetching(queryHash: string): void {
    this.saidMeanwhile.delete(queryHash);
    this.outdated.delete(queryHash);
  }

  /** Puts what the server said meanwhile, and the pending changes, on top of data that was just fetched. */
  public onFetched(query: CachedQuery): void {
    const { queryHash, queryKey } = query;
    const said = this.saidMeanwhile.get(queryHash) ?? [];
    this.saidMeanwhile.delete(queryHash);

    if (this.edits.size > 0 || said.length > 0) {
      notifyManager.batch((): void => {
        this.keepServerPages(query);
        this.serverStates.set(queryHash, query.state);
        this.rebuild((): void => {
          const editor = new CacheEditor(this.client, undefined, queryHash);
          for (const edit of said) edit(editor);
        });
      });
    }
    if (this.outdated.delete(queryHash)) void this.client.invalidateQueries({ queryKey, exact: true });
  }

  /** The server's version of a result, if a pending change has altered it. */
  public serverState(queryHash: string): CachedState | undefined {
    return this.serverStates.get(queryHash);
  }

  /** Forgets everything. For when the cache itself is cleared. */
  public clear(): void {
    this.edits.clear();
    this.serverStates.clear();
    this.saidMeanwhile.clear();
    this.outdated.clear();
  }

  /** Goes back to the server's version, changes that version, and applies the pending changes to it again. */
  private rebuild(changeServerVersion?: () => void): void {
    // In one batch, so that no screen sees the steps in between.
    notifyManager.batch((): void => {
      const states = [...this.serverStates];
      this.serverStates.clear();
      for (const [queryHash, state] of states) this.restore(queryHash, state);

      changeServerVersion?.();
      for (const edit of this.edits.values()) edit(this.editor);
    });
  }

  /**
   * Corrects a list to which a next page was just added. TanStack Query puts the new page after the pages that were on
   * screen, with the pending changes in them, and those are not the server's.
   */
  private keepServerPages(query: CachedQuery): void {
    const server = this.serverStates.get(query.queryHash);
    if (server === undefined || query.state.fetchMeta?.fetchMore === undefined) return;

    type List = InfiniteData<JsonValue, PageCursor>;
    const fetched = this.client.getQueryData<List>(query.queryKey);
    this.restore(query.queryHash, server);
    const known = this.client.getQueryData<List>(query.queryKey);
    if (fetched === undefined || known === undefined) return;

    writeData(this.client, query, { ...fetched, pages: [...known.pages, ...fetched.pages.slice(known.pages.length)] });
  }

  /** Puts the server's version of one result back. The result may have left the cache in the meantime. */
  private restore(queryHash: string, { data, dataUpdatedAt, status }: CachedState): void {
    const query = this.client.getQueryCache().get(queryHash);
    if (query === undefined) return;

    if (data === undefined) query.setState({ data, dataUpdatedAt, status });
    else writeData(this.client, query, data);
  }
}
