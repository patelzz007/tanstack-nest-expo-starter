import type { Todo } from "@repo/contracts";
import { describe, expect, it, vi } from "vite-plus/test";

import { todo } from "../../../../../../../packages/query/test/fixtures";
import type { OpenTodo } from "../todo-row";
import { createRowActions, rowIsLocked, rowTitle, todoOf, type TodoRowAction } from "../todo-row-actions";

const milk = todo(1, { title: "Buy milk" });
const oats = todo(2, { title: "Buy oats", done: true });
const rent = todo(3, { title: "Pay the rent", locked: true });

/** The actions, with what they were asked to do. */
function actions(): {
  readonly byId: (id: string) => TodoRowAction | undefined;
  readonly onOpen: ReturnType<typeof vi.fn<OpenTodo>>;
  readonly onMark: ReturnType<typeof vi.fn<(todo: Todo, done: boolean) => void>>;
} {
  const onOpen = vi.fn<OpenTodo>();
  const onMark = vi.fn<(todo: Todo, done: boolean) => void>();
  const all = createRowActions(onOpen, onMark);
  return { byId: (id) => all.find((action) => action.id === id), onOpen, onMark };
}

/** The ids of the actions a row's menu shows. */
function shown(original: Todo | { readonly name: string }): string[] {
  return createRowActions(vi.fn(), vi.fn())
    .filter((action) => action.visible({ original }))
    .map(({ id }) => id);
}

describe("a row", () => {
  it("is read back as the todo it shows, or as none", () => {
    expect(todoOf({ original: milk })).toEqual(milk);
    expect(todoOf({ original: { name: "not a todo" } })).toBeNull();
  });

  it("is named by its title", () => {
    expect(rowTitle({ original: milk })).toBe("Buy milk");
    expect(rowTitle({ original: { name: "not a todo" } })).toBe("todo");
  });

  it("is locked only when its todo is", () => {
    expect(rowIsLocked({ original: rent })).toBe(true);
    expect(rowIsLocked({ original: milk })).toBe(false);
    expect(rowIsLocked({ original: { name: "not a todo" } })).toBe(false);
  });
});

describe("the menu of a row", () => {
  it("offers what fits the todo, and nothing for a row that is none", () => {
    expect(shown(milk)).toEqual(["view", "edit", "done", "remove"]);
    expect(shown(oats)).toEqual(["view", "edit", "not-done", "remove"]);
    expect(shown(rent)).toEqual(["view-locked"]);
    expect(shown({ name: "not a todo" })).toEqual([]);
  });

  it("opens the dialogs and marks the todo", () => {
    const { byId, onOpen, onMark } = actions();
    for (const id of ["view", "view-locked", "edit", "remove", "done", "not-done"]) byId(id)?.onSelect({ original: milk });

    expect(onOpen.mock.calls).toEqual([
      ["view", milk],
      ["view", milk],
      ["edit", milk],
      ["remove", milk],
    ]);
    expect(onMark.mock.calls).toEqual([
      [milk, true],
      [milk, false],
    ]);
  });

  it("does nothing for a row that is none", () => {
    const { byId, onOpen } = actions();

    byId("view")?.onSelect?.({ original: { name: "not a todo" } });

    expect(onOpen).not.toHaveBeenCalled();
  });
});
