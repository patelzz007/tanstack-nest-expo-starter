import type { GridBulkOutcome, GridOutcomeIssue, GridSelectionScope } from "@repo/contracts";

import { TodoRuleError } from "../domain/todo-errors.js";
import type { Todo } from "../domain/todo.js";
import type { TodoSelector } from "./ports/todo-grid.js";
import type { TodoRepository } from "./ports/todo-repository.js";
import { findOnList } from "./todo-lookup.js";

/** How many todos an outcome names. The contract's `GRID_MAX_OUTCOME_ISSUES`, which a test keeps the same. */
export const MAX_OUTCOME_ISSUES = 100;

/** The todos a selection names, or the conflict that stops a bulk command before it changes anything. */
export type SelectedTodos =
  | { readonly kind: "found"; readonly todos: readonly Todo[] }
  | { readonly kind: "conflict"; readonly outcome: GridBulkOutcome };

/** An issue about one todo. */
function issueOf(rowId: string, message: string): GridOutcomeIssue {
  return { rowId, columnId: null, message };
}

/**
 * The todos on the list that a selection names, read when the command runs (answer 56, spec §5.8). Picked todos that
 * are gone, or a different number of todos matching than the person confirmed, are a conflict: the person sees the
 * new count and decides again (answer 37).
 */
export function selectTodos(todos: TodoRepository, selector: TodoSelector, selection: GridSelectionScope): SelectedTodos {
  if (selection.kind === "explicit") {
    const missing = selection.ids.filter((id: string): boolean => todos.find(id) === undefined);
    if (missing.length === 0) return { kind: "found", todos: selection.ids.map((id: string): Todo => findOnList(todos, id)) };

    const issues = missing
      .slice(0, MAX_OUTCOME_ISSUES)
      .map((id: string): GridOutcomeIssue => issueOf(id, "This todo no longer exists"));
    const actualCount = selection.ids.length - missing.length;
    return { kind: "conflict", outcome: { kind: "conflict", expectedCount: selection.ids.length, actualCount, issues } };
  }

  const excluded = new Set(selection.excluded);
  const ids = selector.idsMatching(selection.match).filter((id: string): boolean => !excluded.has(id));
  if (ids.length !== selection.expectedCount) {
    return {
      kind: "conflict",
      outcome: { kind: "conflict", expectedCount: selection.expectedCount, actualCount: ids.length, issues: [] },
    };
  }

  return { kind: "found", todos: ids.map((id: string): Todo => findOnList(todos, id)) };
}

/**
 * Applies a change to every todo, or to none of them: the todos whose rules refuse it are named in a rejected outcome,
 * and nothing is stored (spec §10: multi-row changes are atomic). The todos are fresh aggregates, so a refused change
 * is simply never saved.
 */
export function changeAll(todos: readonly Todo[], change: (todo: Todo) => void): GridBulkOutcome | null {
  const refused: GridOutcomeIssue[] = [];
  for (const todo of todos) {
    try {
      change(todo);
    } catch (error) {
      if (!(error instanceof TodoRuleError)) throw error;
      refused.push(issueOf(todo.id, error.message));
    }
  }
  if (refused.length === 0) return null;

  const reason = `${refused.length} of the ${todos.length} todos cannot be changed, so none was`;
  return { kind: "rejected", reason, issues: refused.slice(0, MAX_OUTCOME_ISSUES) };
}
