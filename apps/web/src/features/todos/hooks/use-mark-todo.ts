import type { Todo } from "@repo/contracts";
import { restoreStrandedFocus } from "@repo/ui/lib/core/restore-stranded-focus";
import { type RefObject, useCallback, useLayoutEffect, useRef } from "react";

import { useUpdateTodo } from "../application/todo-commands";
import type { MarkTodo } from "../components/todo-row";

/**
 * Marks a todo as done, or as not done. It may then no longer match the filter, and its row leaves together with the
 * button that was pressed. `fallbackFocus` receives the focus in that case.
 */
export function useMarkTodo(shown: readonly Todo[], fallbackFocus: RefObject<HTMLElement | null>): MarkTodo {
  const { run } = useUpdateTodo();
  const marked = useRef<string>(undefined);
  useLayoutEffect((): void => {
    const id = marked.current;
    marked.current = undefined;
    if (id !== undefined && !shown.some((todo): boolean => todo.id === id)) restoreStrandedFocus(fallbackFocus.current);
  }, [fallbackFocus, shown]);

  return useCallback(
    ({ id }, done): void => {
      marked.current = id;
      run({ id, done });
    },
    [run],
  );
}
