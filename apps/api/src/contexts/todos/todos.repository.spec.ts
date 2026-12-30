import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import type { Todo } from "@repo/contracts";

import { ApiException } from "../../platform/errors/api-exception.js";
import { ActivityLog } from "./activity-log.js";
import { TodoEvents } from "./todo-events.js";
import { TodoTrash } from "./todo-trash.js";
import { MAX_TODOS, readSeed, TodosRepository } from "./todos.repository.js";
import { TodosService } from "./todos.service.js";

/** A todo with a number in its ID. */
const todo = (index: number, createdAt = 0): Todo => ({
  id: `0b0f3f4e-6c1d-4d3a-9a53-${String(index).padStart(12, "0")}`,
  title: `Todo ${index}`,
  done: false,
  createdAt,
  updatedAt: createdAt,
});

describe("readSeed", () => {
  let directory: string;

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), "todos-"));
  });

  afterAll(async () => {
    await rm(directory, { recursive: true });
  });

  /** Writes a seed file and reads it back. */
  const read = async (content: string): Promise<Todo[]> => {
    const file = join(directory, "seed.json");
    await writeFile(file, content);
    return readSeed(pathToFileURL(file));
  };

  it("reads todos that match the contract", async () => {
    expect(await read(JSON.stringify([todo(1)]))).toEqual([todo(1)]);
  });

  it.each([
    { name: "a todo is not valid", content: JSON.stringify([{ ...todo(1), id: "1" }]), message: "Invalid UUID" },
    { name: "an ID occurs twice", content: JSON.stringify([todo(1), todo(1)]), message: "IDs must be unique" },
    { name: "it is not JSON", content: "[", message: "JSON" },
  ])("fails when $name", async ({ content, message }) => {
    await expect(read(content)).rejects.toThrow(message);
  });
});

describe("TodosRepository", () => {
  it("pages through todos of the same millisecond without losing one", () => {
    const repository = new TodosRepository([todo(3), todo(1), todo(2), todo(4, 1)]);
    const first = repository.findPage({}, { limit: 2 });
    const second = repository.findPage({}, { limit: 2, cursor: first.meta.nextCursor ?? "" });

    expect([...first.data, ...second.data]).toEqual([todo(4, 1), todo(1), todo(2), todo(3)]);
    expect(second.meta.nextCursor).toBeNull();
  });
});

describe("TodosService", () => {
  it("refuses another todo when the list is full, and has room again after a removal", () => {
    const repository = new TodosRepository(Array.from({ length: MAX_TODOS }, (_, index) => todo(index)));
    const clock = { now: (): number => 5 };
    const service = new TodosService(repository, new TodoEvents(), clock, new TodoTrash(), new ActivityLog(clock));
    const create = (): Todo => service.create({ title: "One more", done: false });

    expect(create).toThrow(ApiException);
    service.remove(todo(0).id);
    expect(create()).toMatchObject({ createdAt: 5, updatedAt: 5 });
  });
});
