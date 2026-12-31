import { TodoIdSchema } from "@repo/contracts";

import { RandomTodoIds } from "./random-todo-ids.js";

describe("RandomTodoIds", () => {
  it("makes a different valid todo ID each time", () => {
    const ids = new RandomTodoIds();
    const [first, second] = [ids.next(), ids.next()];

    expect(TodoIdSchema.parse(first)).toBe(first);
    expect(first).not.toBe(second);
  });
});
