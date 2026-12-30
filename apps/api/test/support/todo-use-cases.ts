import { CommandBus, CqrsModule, QueryBus } from "@nestjs/cqrs";
import { Test } from "@nestjs/testing";
import type { Page, PageQuery, Todo as TodoView, TodoChange, TodoFilters, TodoPageQuery } from "@repo/contracts";
import type { Activity, TodoOverview, TrashedTodo } from "@repo/contracts/admin";

import { ActivityLog, ActivityReader, type NewActivity } from "../../src/contexts/todos/application/ports/activity-log.js";
import { Clock } from "../../src/contexts/todos/application/ports/clock.js";
import { IdGenerator } from "../../src/contexts/todos/application/ports/id-generator.js";
import { TodoChangePublisher } from "../../src/contexts/todos/application/ports/todo-changes.js";
import { OverviewReader, TodoReader, TrashReader } from "../../src/contexts/todos/application/ports/todo-readers.js";
import { StartingTodos, TodoRepository } from "../../src/contexts/todos/application/ports/todo-repository.js";
import { TrashRepository } from "../../src/contexts/todos/application/ports/trash-repository.js";
import { TODO_HANDLERS } from "../../src/contexts/todos/application/todo-handlers.js";
import { toTodoView } from "../../src/contexts/todos/application/todo-view.js";
import type { TodoState } from "../../src/contexts/todos/domain/todo-state.js";
import { TodoTitle } from "../../src/contexts/todos/domain/todo-title.js";
import { Todo } from "../../src/contexts/todos/domain/todo.js";

/** The ID of the todo with this number. */
export const idOf = (index: number): string => `0b0f3f4e-6c1d-4d3a-9a53-${String(index).padStart(12, "0")}`;

/** The state of a todo on the list with a number in its ID, made at the moment of its number. */
export function stateOf(index: number, changes: Partial<TodoState> = {}): TodoState {
  return {
    id: idOf(index),
    title: TodoTitle.of(`Todo ${index}`),
    done: false,
    createdAt: index,
    updatedAt: index,
    lock: "never-locked",
    trashedAt: null,
    ...changes,
  };
}

/** A new aggregate of a stored state, as a store hands one out: what it held is not changed with it. */
function readBack(state: TodoState | undefined): Todo | undefined {
  return state === undefined ? undefined : Todo.rehydrate(state);
}

/**
 * The list as a map of states. It also knows the todos it started with. Like the real adapter, it keeps the state a
 * todo had when it was saved and hands out a new aggregate on every read, so a change that is not saved is lost.
 */
export class FakeTodoList implements TodoRepository, StartingTodos {
  public readonly todos = new Map<string, TodoState>();

  public constructor(
    private readonly starting: readonly TodoState[],
    private readonly capacity: number,
  ) {
    for (const state of starting) this.todos.set(state.id, state);
  }

  /** A new aggregate of the todo with this ID, if there is one. */
  public find(id: string): Todo | undefined {
    return readBack(this.todos.get(id));
  }

  /** Whether the capacity is not reached. */
  public hasRoom(): boolean {
    return this.todos.size < this.capacity;
  }

  /** Stores the todo as it is now. A state never changes, so keeping it keeps a copy. Refuses one in the trash. */
  public save(todo: Todo): void {
    if (todo.state.trashedAt !== null) throw new Error("A todo in the trash cannot be kept on the list");
    this.todos.set(todo.id, todo.state);
  }

  /** Forgets the todo. */
  public delete(id: string): void {
    this.todos.delete(id);
  }

  /** New aggregates of every todo, in the order of the map. */
  public all(): Todo[] {
    return [...this.todos.values()].map((state): Todo => Todo.rehydrate(state));
  }

  /** Keeps only these. */
  public replaceAll(todos: readonly Todo[]): void {
    this.todos.clear();
    for (const todo of todos) this.save(todo);
  }

  /** New aggregates of the starting todos. */
  public load(): Todo[] {
    return this.starting.map((state): Todo => Todo.rehydrate(state));
  }

  /** How the todo with this ID is published, if it is on the list. */
  public viewOf(id: string): TodoView | undefined {
    const state = this.todos.get(id);
    return state === undefined ? undefined : toTodoView(state);
  }
}

/** The trash as a map of states. Like the list, it keeps copies and hands out a new aggregate on every read. */
export class FakeTrash implements TrashRepository {
  public readonly todos = new Map<string, TodoState>();

  /** A new aggregate of the todo with this ID, if there is one. */
  public find(id: string): Todo | undefined {
    return readBack(this.todos.get(id));
  }

  /** Keeps the todo as it is now. Refuses one that was not moved to the trash. */
  public put(todo: Todo): void {
    if (todo.state.trashedAt === null) throw new Error("Only a todo that was moved to the trash can be kept in it");
    this.todos.set(todo.id, todo.state);
  }

  /** Forgets the todo. */
  public delete(id: string): void {
    this.todos.delete(id);
  }

  /** Forgets all of them. */
  public clear(): void {
    this.todos.clear();
  }
}

/** The answers of the read side, and the questions it was asked. */
export class FakeReads implements TodoReader {
  public readonly asked: Array<{ readonly filters: TodoFilters; readonly query: TodoPageQuery }> = [];
  public readonly todoPage: Page<TodoView> = { data: [toTodoView(stateOf(1))], meta: { nextCursor: null, limit: 1 } };
  public readonly trashPage: Page<TrashedTodo> = { data: [], meta: { nextCursor: null, limit: 5 } };
  public readonly activityPage: Page<Activity> = { data: [], meta: { nextCursor: "next", limit: 2 } };
  public readonly overview: TodoOverview = {
    total: 1,
    open: 1,
    done: 0,
    locked: 0,
    trashed: 0,
    completionRate: 0,
    addedPerDay: [{ day: 0, count: 1 }],
  };

  public constructor(private readonly todos: FakeTodoList) {}

  /** The todo as the list holds it. */
  public byId(id: string): TodoView | undefined {
    return this.todos.viewOf(id);
  }

  /** The same page, whatever is asked. */
  public page(filters: TodoFilters, query: TodoPageQuery): Page<TodoView> {
    this.asked.push({ filters, query });
    return this.todoPage;
  }
}

/** A write to the log, or an announcement on the stream. */
export type SideEffect = "logged" | "announced";

export interface TodoUseCases {
  readonly commands: CommandBus;
  readonly queries: QueryBus;
  readonly list: FakeTodoList;
  readonly trash: FakeTrash;
  readonly reads: FakeReads;
  /** What the log was asked to write, the earliest first. */
  readonly activity: NewActivity[];
  /** What the stream was asked to announce, the earliest first. */
  readonly changes: TodoChange[];
  /** The order in which the log wrote and the stream announced, the earliest first. */
  readonly sideEffects: SideEffect[];
  /** The pages of the log and the trash that were asked for. */
  readonly pagesAsked: PageQuery[];
  /** Sets the time, which otherwise stands still at 1000. */
  setTime(now: number): void;
  close(): Promise<void>;
}

export interface UseCaseOptions {
  /** The todos the list starts with. */
  readonly starting?: readonly TodoState[];
  /** How many todos the list holds. */
  readonly capacity?: number;
}

/**
 * The todos use cases on the real command, query and event buses, with fake ports in place of storage, the log and the
 * stream. Nothing listens for HTTP.
 */
export async function startTodoUseCases({ starting = [], capacity = 1000 }: UseCaseOptions = {}): Promise<TodoUseCases> {
  let now = 1000;
  let lastId = 100;
  const list = new FakeTodoList(starting, capacity);
  const trash = new FakeTrash();
  const reads = new FakeReads(list);
  const activity: NewActivity[] = [];
  const changes: TodoChange[] = [];
  const sideEffects: SideEffect[] = [];
  const pagesAsked: PageQuery[] = [];

  const clock: Clock = { now: (): number => now };
  const ids: IdGenerator = {
    next: (): string => {
      lastId += 1;
      return idOf(lastId);
    },
  };
  const log: ActivityLog = {
    record: (entry): void => {
      activity.push(entry);
      sideEffects.push("logged");
    },
  };
  const publisher: TodoChangePublisher = {
    publish: (change): void => {
      changes.push(change);
      sideEffects.push("announced");
    },
  };
  const activityReader: ActivityReader = {
    page: (query): Page<Activity> => {
      pagesAsked.push(query);
      return reads.activityPage;
    },
  };
  const trashReader: TrashReader = {
    page: (query): Page<TrashedTodo> => {
      pagesAsked.push(query);
      return reads.trashPage;
    },
  };
  const overviewReader: OverviewReader = { overview: (): TodoOverview => reads.overview };

  const testing = await Test.createTestingModule({
    imports: [CqrsModule.forRoot()],
    providers: [
      ...TODO_HANDLERS,
      { provide: TodoRepository, useValue: list },
      { provide: StartingTodos, useValue: list },
      { provide: TrashRepository, useValue: trash },
      { provide: TodoReader, useValue: reads },
      { provide: TrashReader, useValue: trashReader },
      { provide: OverviewReader, useValue: overviewReader },
      { provide: ActivityLog, useValue: log },
      { provide: ActivityReader, useValue: activityReader },
      { provide: TodoChangePublisher, useValue: publisher },
      { provide: Clock, useValue: clock },
      { provide: IdGenerator, useValue: ids },
    ],
  }).compile();
  await testing.init();

  return {
    commands: testing.get(CommandBus),
    queries: testing.get(QueryBus),
    list,
    trash,
    reads,
    activity,
    changes,
    sideEffects,
    pagesAsked,
    setTime: (time): void => {
      now = time;
    },
    close: (): Promise<void> => testing.close(),
  };
}
