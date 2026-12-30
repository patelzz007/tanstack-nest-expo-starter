import { TodoTitleLengthError } from "./todo-errors.js";

/**
 * The most characters a title may have. The contract holds a title to the same limit where it enters the API, and
 * `infrastructure/todo-records.spec.ts` fails when the two disagree.
 */
export const MAX_TITLE_LENGTH = 200;

/** What a todo says. It is never empty and never longer than `MAX_TITLE_LENGTH` characters. */
export class TodoTitle {
  private constructor(public readonly text: string) {}

  /** The title with this text. Fails when the text is empty or too long. */
  public static of(text: string): TodoTitle {
    if (text.length === 0 || text.length > MAX_TITLE_LENGTH) throw new TodoTitleLengthError(MAX_TITLE_LENGTH);

    return new TodoTitle(text);
  }

  /** Whether both titles say the same. */
  public equals(other: TodoTitle): boolean {
    return this.text === other.text;
  }
}
