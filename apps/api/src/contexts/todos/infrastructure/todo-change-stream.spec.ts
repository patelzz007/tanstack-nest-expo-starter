import type { TodoChange } from "@repo/contracts";

import { TodoChangeStream } from "./todo-change-stream.js";

describe("TodoChangeStream", () => {
  it("tells whoever watches about later changes, and ends when the module stops", () => {
    const stream = new TodoChangeStream();
    stream.publish({ type: "todos.changed.v1" });

    const seen: TodoChange[] = [];
    let ended = false;
    stream.changes.subscribe({
      next: (change) => seen.push(change),
      complete: () => {
        ended = true;
      },
    });
    stream.publish({ type: "todo.removed.v1", id: "a" });
    stream.onModuleDestroy();

    expect(seen).toEqual([{ type: "todo.removed.v1", id: "a" }]);
    expect(ended).toBe(true);
  });
});
