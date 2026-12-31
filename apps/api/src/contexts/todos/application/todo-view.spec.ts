import { stateOf } from "../../../../test/support/todo-use-cases.js";
import { toTodoView } from "./todo-view.js";

describe("toTodoView", () => {
  it("publishes a todo, leaving `locked` out until it is first locked", () => {
    expect(toTodoView(stateOf(1, { done: true, updatedAt: 5 }))).toEqual({
      id: stateOf(1).id,
      title: "Todo 1",
      done: true,
      createdAt: 1,
      updatedAt: 5,
    });
    expect(Object.keys(toTodoView(stateOf(1)))).not.toContain("locked");
    expect(toTodoView(stateOf(1, { lock: "locked" })).locked).toBe(true);
    expect(toTodoView(stateOf(1, { lock: "unlocked" })).locked).toBe(false);
  });
});
