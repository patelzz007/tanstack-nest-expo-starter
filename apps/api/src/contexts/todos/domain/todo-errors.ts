/** The rules of a todo that a change can break. */
export type TodoRule = "title-length" | "locked" | "in-trash" | "not-in-trash";

/** A change that the rules of a todo do not allow. Nothing changed when it is thrown. */
export class TodoRuleError extends Error {
  public override readonly name: string = "TodoRuleError";

  protected constructor(
    public readonly rule: TodoRule,
    message: string,
  ) {
    super(message);
  }
}

/** A title that is empty or longer than a title may be. */
export class TodoTitleLengthError extends TodoRuleError {
  public constructor(maxLength: number) {
    super("title-length", `A title has 1 to ${maxLength} characters`);
  }
}

/** A change, or a move to the trash, of a todo that an administrator has locked. */
export class TodoLockedError extends TodoRuleError {
  public constructor() {
    super("locked", "This todo is locked, so it cannot be changed or deleted");
  }
}

/** A change to a todo in the trash, which has to be restored first. */
export class TodoInTrashError extends TodoRuleError {
  public constructor() {
    super("in-trash", "This todo is in the trash, so it cannot be changed");
  }
}

/** A restore or purge of a todo that is not in the trash. */
export class TodoNotInTrashError extends TodoRuleError {
  public constructor() {
    super("not-in-trash", "Only a todo in the trash can be restored or deleted for good");
  }
}
