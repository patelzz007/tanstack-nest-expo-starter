import { CommandBus } from "@nestjs/cqrs";
import { Test } from "@nestjs/testing";
import type { TodoChange } from "@repo/contracts";

import { AppModule } from "../../src/app.module.js";
import { Clock } from "../../src/contexts/todos/application/ports/clock.js";
import { TodoSelector } from "../../src/contexts/todos/application/ports/todo-grid.js";
import { InMemoryTodos } from "../../src/contexts/todos/infrastructure/in-memory-todos.js";
import { InMemoryTrash } from "../../src/contexts/todos/infrastructure/in-memory-trash.js";
import { TodoChangeStream } from "../../src/contexts/todos/infrastructure/todo-change-stream.js";
import type { TodoRecord } from "../../src/contexts/todos/infrastructure/todo-records.js";

/** The ID of the todo with this number. */
export const gridIdOf = (index: number): string => `0b0f3f4e-6c1d-4d3a-9a53-${String(index).padStart(12, "0")}`;

/** A stored todo with a number in its ID and title, made at the moment of its number. */
export function gridTodoOf(index: number, changes: Partial<TodoRecord> = {}): TodoRecord {
  return { id: gridIdOf(index), title: `Todo ${index}`, done: false, createdAt: index, updatedAt: index, ...changes };
}

export interface TodoGridUseCases {
  readonly commands: CommandBus;
  readonly list: InMemoryTodos;
  readonly trash: InMemoryTrash;
  /** How many times the selector was asked which todos match. */
  readonly selections: () => number;
  /** What the stream announced, the earliest first. */
  readonly changes: TodoChange[];
  close(): Promise<void>;
}

/**
 * The whole application on the real buses, with its own in-memory adapters, the time standing still at 5000, and no HTTP:
 * the grid's commands run end to end through the selector, the aggregates, the trash and the stream.
 */
export async function startTodoGridUseCases(starting: readonly TodoRecord[]): Promise<TodoGridUseCases> {
  const list = new InMemoryTodos(starting);
  let selections = 0;
  const testing = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(InMemoryTodos)
    .useValue(list)
    .overrideProvider(Clock)
    .useValue({ now: (): number => 5000 })
    .compile();
  await testing.init();

  const selector = testing.get<TodoSelector>(TodoSelector);
  const idsMatching = selector.idsMatching.bind(selector);
  selector.idsMatching = (match): string[] => {
    selections += 1;
    return idsMatching(match);
  };
  const changes: TodoChange[] = [];
  testing.get(TodoChangeStream).changes.subscribe((change: TodoChange): void => {
    changes.push(change);
  });

  return {
    commands: testing.get(CommandBus),
    list,
    trash: testing.get(InMemoryTrash),
    selections: (): number => selections,
    changes,
    close: (): Promise<void> => testing.close(),
  };
}
