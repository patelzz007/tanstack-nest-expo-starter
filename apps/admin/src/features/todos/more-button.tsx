import { Button } from "@repo/ui/components/button";
import type { UseInfiniteQueryResult } from "@tanstack/react-query";
import type { JSX } from "react";

interface MoreButtonProps {
  readonly children: string;
  readonly list: Pick<UseInfiniteQueryResult, "hasNextPage" | "isFetchingNextPage" | "fetchNextPage">;
}

/** Fetches the next page of a list, and disappears after the last one. A failure is shown by the list. */
export function MoreButton({ children, list }: MoreButtonProps): JSX.Element | null {
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = list;
  if (!hasNextPage) return null;

  return (
    <Button variant="outline" className="self-center" loading={isFetchingNextPage} onClick={(): void => void fetchNextPage()}>
      {children}
    </Button>
  );
}
