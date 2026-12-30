// How a failed command of the todos is named in the message about it.
import type { ChangeFailure } from "@repo/query";

/** What did not happen, by the name of the endpoint. */
const TITLES: ReadonlyMap<string, string> = new Map([
  ["todos.create", "The todo was not added"],
  ["todos.replace", "The todo was not changed"],
  ["todos.update", "The todo was not changed"],
  ["todos.remove", "The todo was not deleted"],
]);

/** The heading of the message about a failed change. The reason goes under it. */
export function todoFailureTitle(mutationKey: ChangeFailure["mutationKey"]): string {
  return TITLES.get((mutationKey ?? []).join(".")) ?? "A change was not saved";
}
