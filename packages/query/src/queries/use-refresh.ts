import type { Mutation, QueryKey } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { useApiClient } from "../client-context.js";

/** How long to collect what others changed before anything is fetched again. */
const REFRESH_PAUSE_MS = 250;

/** What can be fetched again: the calls of one endpoint, or of a whole resource. */
export interface Refreshable {
  pathKey(): QueryKey;
}

/**
 * Returns a function that fetches again what is on screen of these endpoints or resources, once for all calls of a short
 * time. It is for a stream that says that others changed something, but not what that does to a list. Anything that is
 * not on screen is fetched when it is used.
 *
 * It does nothing while a change of our own is under way: once the last of them is done, everything is fetched anyway.
 */
export function useRefresh(parts: readonly Refreshable[]): () => void {
  const { queryClient, outdatedKeys } = useApiClient();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastCallAt = useRef(0);
  useEffect(
    (): (() => void) => (): void => {
      clearTimeout(timer.current);
      timer.current = undefined;
    },
    [],
  );

  /** Whether a change of our own makes this needless, because it has these parts fetched again when it is done. */
  const isCovered = (isOwn: (mutation: Mutation) => boolean): boolean =>
    parts
      .flatMap((part): readonly QueryKey[] => outdatedKeys(part.pathKey()))
      .some((mutationKey): boolean => queryClient.getMutationCache().findAll({ mutationKey }).some(isOwn));

  return (): void => {
    if (isCovered(({ state }): boolean => state.status === "pending")) return;

    lastCallAt.current = Date.now();
    // Not started anew by each call, or a busy list would never be fetched.
    if (timer.current !== undefined) return;
    timer.current = setTimeout((): void => {
      timer.current = undefined;
      if (isCovered(({ state }): boolean => state.submittedAt >= lastCallAt.current)) return;
      for (const part of parts) void queryClient.invalidateQueries({ queryKey: part.pathKey() });
    }, REFRESH_PAUSE_MS);
  };
}
