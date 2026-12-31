import { InMemoryTodos } from "../src/contexts/todos/infrastructure/in-memory-todos.js";
import { errorOf, send, startApp, type TestApp } from "./support/test-app.js";

const ID = "0b0f3f4e-6c1d-4d3a-9a53-2f7f5f1f7a10";

describe("a stored todo that breaks the rules of a todo (e2e)", () => {
  let server: TestApp;

  beforeAll(async () => {
    // The API never stores an empty title, so the list starts with one, as a store that was changed by hand might.
    const corrupt = new InMemoryTodos([{ id: ID, title: "", done: false, createdAt: 0, updatedAt: 0 }]);
    server = await startApp([], (module) => module.overrideProvider(InMemoryTodos).useValue(corrupt));
  });

  afterAll(async () => {
    await server.app.close();
  });

  it("is the API's fault, not the caller's: a change to it fails as an internal error", async () => {
    const reply = await send(`${server.origin}/todos/${ID}`, "PATCH", { done: true });

    expect(reply.status).toBe(500);
    expect(errorOf(reply)).toMatchObject({ code: "INTERNAL_ERROR", message: "Something went wrong" });
  });
});
