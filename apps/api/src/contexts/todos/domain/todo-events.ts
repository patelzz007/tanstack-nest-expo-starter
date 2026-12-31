import type { TodoState } from "./todo-state.js";

/** A todo was added to the list. */
export class TodoCreated {
  public readonly type = "created";

  public constructor(
    public readonly todo: TodoState,
    public readonly at: number,
  ) {}
}

/** The content of a todo changed. `previous` is how it was before. */
export class TodoEdited {
  public readonly type = "edited";

  public constructor(
    public readonly todo: TodoState,
    public readonly previous: TodoState,
    public readonly at: number,
  ) {}
}

/** An administrator locked a todo. */
export class TodoLocked {
  public readonly type = "locked";

  public constructor(
    public readonly todo: TodoState,
    public readonly at: number,
  ) {}
}

/** An administrator unlocked a todo. */
export class TodoUnlocked {
  public readonly type = "unlocked";

  public constructor(
    public readonly todo: TodoState,
    public readonly at: number,
  ) {}
}

/** A todo left the list for the trash. */
export class TodoMovedToTrash {
  public readonly type = "moved-to-trash";

  public constructor(
    public readonly todo: TodoState,
    public readonly at: number,
  ) {}
}

/** A todo came back from the trash, as it was. */
export class TodoRestored {
  public readonly type = "restored";

  public constructor(
    public readonly todo: TodoState,
    public readonly at: number,
  ) {}
}

/** A todo in the trash was deleted for good. `todo` is how it was last. */
export class TodoPurged {
  public readonly type = "purged";

  public constructor(
    public readonly todo: TodoState,
    public readonly at: number,
  ) {}
}

/** How one starting todo differs from what the list held before a reset. */
export type ResetChange =
  /** It was not on the list. */
  | { readonly kind: "re-added"; readonly todo: TodoState }
  /** It was on the list, but not as it started. */
  | { readonly kind: "reverted"; readonly todo: TodoState };

/**
 * The list went back to the todos it started with, and the trash was emptied. Only what differed is named: the IDs
 * that were removed, in the order the list held them, and then the starting todos that came back, in their order.
 */
export class TodoListReset {
  public readonly type = "list-reset";

  public constructor(
    public readonly removedIds: readonly string[],
    public readonly changes: readonly ResetChange[],
    public readonly at: number,
  ) {}
}

/** Something that happened to one todo. */
export type TodoEvent = TodoCreated | TodoEdited | TodoLocked | TodoUnlocked | TodoMovedToTrash | TodoRestored | TodoPurged;

/** Something that happened to the todos: to one of them, or to the whole list. */
export type TodoListEvent = TodoEvent | TodoListReset;
