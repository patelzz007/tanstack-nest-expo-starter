/** Why a use case could not do what it was asked, apart from the rules of a todo. */
export type TodoFailure = "not-found" | "not-in-trash" | "id-taken" | "list-full" | "id-in-use";

/** A use case that cannot be carried out in the state the todos are in. Nothing changed when it is thrown. */
export class TodoUseCaseError extends Error {
  public override readonly name: string = "TodoUseCaseError";

  protected constructor(
    public readonly failure: TodoFailure,
    message: string,
  ) {
    super(message);
  }
}

/** There is no todo with the ID on the list. */
export class TodoNotFoundError extends TodoUseCaseError {
  public constructor() {
    super("not-found", "This todo does not exist");
  }
}

/** There is no todo with the ID in the trash. */
export class TodoNotTrashedError extends TodoUseCaseError {
  public constructor() {
    super("not-in-trash", "This todo is not in the trash");
  }
}

/** A new todo asked for an ID that a todo on the list has. */
export class TodoIdTakenError extends TodoUseCaseError {
  public constructor() {
    super("id-taken", "A todo with this ID already exists");
  }
}

/** The list has no room for another todo. */
export class TodoListFullError extends TodoUseCaseError {
  public constructor() {
    super("list-full", "The list is full. Remove a todo first");
  }
}

/** A todo cannot come back from the trash, because a new one on the list has its ID. */
export class TodoIdInUseError extends TodoUseCaseError {
  public constructor() {
    super("id-in-use", "There is a new todo with the same ID");
  }
}
