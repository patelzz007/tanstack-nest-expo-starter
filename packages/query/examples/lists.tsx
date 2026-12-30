import { api, joinPages } from "@repo/query";
import { type JSX, useState } from "react";

/** A list that grows. The wrapper passes the cursor from one page to the next. */
export function GrowingTodos(): JSX.Element {
  const { data, hasNextPage, isFetchingNextPage, fetchNextPage } = api.todos.list.useInfiniteQuery(
    { query: { limit: 20 } },
    { select: joinPages },
  );

  return (
    <>
      <ul>
        {data?.map(({ id, title }): JSX.Element => (
          <li key={id}>{title}</li>
        ))}
      </ul>
      {hasNextPage ? (
        <button disabled={isFetchingNextPage} onClick={(): void => void fetchNextPage()}>
          Load more
        </button>
      ) : null}
    </>
  );
}

const PAGE_SIZE = 10;

/** A numbered page in an order of choice. `page` is what turns on `sort`, `order` and `total`. */
export function NumberedTodos(): JSX.Element {
  const [page, setPage] = useState(1);
  const { data, isPlaceholderData } = api.todos.list.useQuery(
    { query: { page, limit: PAGE_SIZE, sort: "title", order: "asc" } },
    { keepPrevious: true }, // The page before stays on screen until this one is there.
  );
  const total = data?.meta.total ?? 0;

  return (
    <>
      <ol aria-busy={isPlaceholderData}>
        {data?.data.map(({ id, title }): JSX.Element => (
          <li key={id}>{title}</li>
        ))}
      </ol>
      <button disabled={page * PAGE_SIZE >= total} onClick={(): void => setPage(page + 1)}>
        Next
      </button>
    </>
  );
}
