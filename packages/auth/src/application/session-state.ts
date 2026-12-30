import type { Session } from "@repo/contracts";

import type { SessionReader } from "../ports/session-reader";

/** What a screen knows about the session at one moment. `loading` lasts until the first read finishes. */
export type SessionSnapshot =
  | { readonly status: "loading" }
  | { readonly status: "signedOut" }
  | { readonly status: "signedIn"; readonly session: Session };

/**
 * The session as a value that can be watched, in the shape React's `useSyncExternalStore` takes. A phone has no router
 * that reads the session per page, so the app holds one of these and refreshes it after each command.
 */
export interface SessionState {
  /** The same object until the session changes, as `useSyncExternalStore` requires. */
  getSnapshot(): SessionSnapshot;
  /** Calls `listener` after each change. Returns the function that stops it, which the caller must call on unmount. */
  subscribe(listener: () => void): () => void;
  /**
   * Reads the session again and tells the listeners if it changed. Resolves to the snapshot after the newest read, and
   * rejects with the reader's error, keeping the old snapshot.
   */
  refresh(): Promise<SessionSnapshot>;
}

const LOADING: SessionSnapshot = { status: "loading" };
const SIGNED_OUT: SessionSnapshot = { status: "signedOut" };

/** The snapshot for what the reader answered. */
function snapshotOf(session: Session | null): SessionSnapshot {
  return session === null ? SIGNED_OUT : { status: "signedIn", session };
}

/** Whether two snapshots say the same, so that a refresh that found nothing new does not re-render every screen. */
function isSameSnapshot(left: SessionSnapshot, right: SessionSnapshot): boolean {
  if (left.status !== "signedIn" || right.status !== "signedIn") return left.status === right.status;
  return JSON.stringify(left.session) === JSON.stringify(right.session);
}

/**
 * Creates a `SessionState` over a reader. It starts `loading` and reads nothing until `refresh()` is first called, so
 * creating one has no side effect. When refreshes overlap, the answer of the last one started wins, so a slow early
 * read cannot overwrite the result of a sign-out that came after it; the earlier calls resolve to that answer too.
 */
export function createSessionState(reader: Pick<SessionReader, "getSession">): SessionState {
  const listeners = new Set<() => void>();
  let snapshot = LOADING;
  let latestRead = 0;
  let newest: Promise<SessionSnapshot> = Promise.resolve(LOADING);

  /** Replaces the snapshot and tells every listener, unless nothing changed. */
  const publish = (next: SessionSnapshot): void => {
    if (isSameSnapshot(snapshot, next)) return;
    snapshot = next;
    for (const listener of listeners) listener();
  };

  /** One read. If a newer one started meanwhile, its answer is the one that counts, so this read waits for it. */
  const read = async (): Promise<SessionSnapshot> => {
    latestRead += 1;
    const ticket = latestRead;
    const next = snapshotOf(await reader.getSession());
    if (ticket !== latestRead) return newest;
    publish(next);
    return snapshot;
  };

  return {
    getSnapshot: (): SessionSnapshot => snapshot,
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return (): void => {
        listeners.delete(listener);
      };
    },
    refresh: (): Promise<SessionSnapshot> => {
      newest = read();
      return newest;
    },
  };
}
