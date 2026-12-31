import { TodoInTrashError, TodoLockedError, TodoNotInTrashError } from "./todo-errors.js";
import {
  TodoCreated,
  TodoEdited,
  type TodoEvent,
  TodoLocked,
  TodoMovedToTrash,
  TodoPurged,
  TodoRestored,
  TodoUnlocked,
} from "./todo-events.js";
import { isSameState, type TodoContent, type TodoState } from "./todo-state.js";
import type { TodoTitle } from "./todo-title.js";

/** Some of the content of a todo. What is left out stays as it is. */
export interface TodoChanges {
  readonly title?: TodoTitle | undefined;
  readonly done?: boolean | undefined;
}

/**
 * A todo: the root of its own small aggregate, and the only way to change one. It keeps its rules: a locked todo cannot
 * be changed or moved to the trash, and a todo in the trash can only be restored or deleted for good.
 *
 * Every change is recorded as an event, which the application takes with `pullEvents` and announces once the todo is
 * stored. A todo with no events has not changed, so it need not be stored. The moment of a change is passed in, so the
 * domain has no clock of its own.
 */
export class Todo {
  private events: TodoEvent[] = [];

  private constructor(private current: TodoState) {}

  /** A new todo on the list, made at this moment. */
  public static create(id: string, content: TodoContent, at: number): Todo {
    const todo = new Todo({ id, ...content, createdAt: at, updatedAt: at, lock: "never-locked", trashedAt: null });
    todo.events.push(new TodoCreated(todo.current, at));

    return todo;
  }

  /** A todo as it was stored. Nothing happened to it, so it has no events. */
  public static rehydrate(state: TodoState): Todo {
    return new Todo(state);
  }

  /** Its ID. */
  public get id(): string {
    return this.current.id;
  }

  /** Everything it is now. */
  public get state(): TodoState {
    return this.current;
  }

  /** Whether the state is the same as that of another todo. */
  public isSameAs(other: Todo): boolean {
    return isSameState(this.current, other.current);
  }

  /** Replaces what it says and whether it is done. */
  public replace(content: TodoContent, at: number): void {
    this.assertChangeable();

    const previous = this.current;
    this.current = { ...previous, title: content.title, done: content.done, updatedAt: at };
    this.events.push(new TodoEdited(this.current, previous, at));
  }

  /** Changes only what is given. It counts as a change even when the values are the same. */
  public amend({ title, done }: TodoChanges, at: number): void {
    this.replace({ title: title ?? this.current.title, done: done ?? this.current.done }, at);
  }

  /** Lets only an administrator change it. Locking a locked todo changes nothing. */
  public lock(at: number): void {
    this.assertOnList();
    if (this.current.lock === "locked") return;

    this.current = { ...this.current, lock: "locked" };
    this.events.push(new TodoLocked(this.current, at));
  }

  /** Lets everyone change it again. Unlocking a todo that is not locked changes nothing. */
  public unlock(at: number): void {
    this.assertOnList();
    if (this.current.lock !== "locked") return;

    this.current = { ...this.current, lock: "unlocked" };
    this.events.push(new TodoUnlocked(this.current, at));
  }

  /** Takes it off the list, into the trash. */
  public moveToTrash(at: number): void {
    this.assertChangeable();

    this.current = { ...this.current, trashedAt: at };
    this.events.push(new TodoMovedToTrash(this.current, at));
  }

  /** Puts it back on the list from the trash, as it was. */
  public restore(at: number): void {
    this.assertInTrash();

    this.current = { ...this.current, trashedAt: null };
    this.events.push(new TodoRestored(this.current, at));
  }

  /** Deletes it for good from the trash. What is left of it is the event. */
  public purge(at: number): void {
    this.assertInTrash();

    this.events.push(new TodoPurged(this.current, at));
  }

  /** What happened to it since it was made, rehydrated or last asked, the earliest first. Asking empties the list. */
  public pullEvents(): TodoEvent[] {
    const events = this.events;
    this.events = [];

    return events;
  }

  /** Fails unless it is on the list and not locked. */
  private assertChangeable(): void {
    this.assertOnList();
    if (this.current.lock === "locked") throw new TodoLockedError();
  }

  /** Fails when it is in the trash. */
  private assertOnList(): void {
    if (this.current.trashedAt !== null) throw new TodoInTrashError();
  }

  /** Fails unless it is in the trash. */
  private assertInTrash(): void {
    if (this.current.trashedAt === null) throw new TodoNotInTrashError();
  }
}
