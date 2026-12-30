import { idOf, startTodoUseCases, stateOf, type TodoUseCases } from "../../../../test/support/todo-use-cases.js";
import { GetOverviewQuery } from "./queries/get-overview.js";
import { GetTodoQuery } from "./queries/get-todo.js";
import { ListActivityQuery } from "./queries/list-activity.js";
import { ListTodosQuery } from "./queries/list-todos.js";
import { ListTrashQuery } from "./queries/list-trash.js";
import { SearchTodosQuery } from "./queries/search-todos.js";
import { TodoNotFoundError } from "./todo-errors.js";
import { toTodoView } from "./todo-view.js";

describe("the todos queries", () => {
  let app: TodoUseCases;

  beforeEach(async () => {
    app = await startTodoUseCases({ starting: [stateOf(1, { lock: "locked" })] });
  });

  afterEach(async () => {
    await app.close();
  });

  it("list without filters, and search with them, passing the page on", async () => {
    const { queries, reads } = app;

    expect(await queries.execute(new ListTodosQuery({ limit: 5 }))).toBe(reads.todoPage);
    expect(await queries.execute(new SearchTodosQuery({ done: true }, { limit: 5, page: 2, sort: "title" }))).toBe(
      reads.todoPage,
    );
    expect(reads.asked).toEqual([
      { filters: {}, query: { limit: 5 } },
      { filters: { done: true }, query: { limit: 5, page: 2, sort: "title" } },
    ]);
  });

  it("read one todo, and report one that is not on the list", async () => {
    const { queries } = app;

    expect(await queries.execute(new GetTodoQuery(idOf(1)))).toEqual(toTodoView(stateOf(1, { lock: "locked" })));
    await expect(queries.execute(new GetTodoQuery(idOf(2)))).rejects.toThrow(TodoNotFoundError);
  });

  it("read the overview, the activity and the trash for an administrator", async () => {
    const { queries, reads, pagesAsked } = app;

    expect(await queries.execute(new GetOverviewQuery())).toBe(reads.overview);
    expect(await queries.execute(new ListActivityQuery({ limit: 2 }))).toBe(reads.activityPage);
    expect(await queries.execute(new ListTrashQuery({ limit: 5, cursor: "c" }))).toBe(reads.trashPage);
    expect(pagesAsked).toEqual([{ limit: 2 }, { limit: 5, cursor: "c" }]);
  });

  it("change nothing", async () => {
    const { queries, activity, changes } = app;
    await queries.execute(new ListTodosQuery({ limit: 5 }));
    await queries.execute(new GetOverviewQuery());

    expect([...activity, ...changes]).toEqual([]);
  });
});
