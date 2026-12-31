import { describe, expect, it } from "vite-plus/test";

import { checkFeatureImports } from "../features.ts";
import { explain } from "../violation.ts";

/** The specifiers that one file's imports are refused for. */
function refused(file: string, ...specifiers: string[]): string[] {
  const source = specifiers.map((specifier, line) => `import { value${line} } from "${specifier}";`).join("\n");
  return checkFeatureImports(file, source).map(({ problem }) => problem.slice("imports ".length).split(",").at(0) ?? "");
}

describe("checkFeatureImports", () => {
  it("lets a route import a feature through its public entry", () => {
    expect(
      refused(
        "apps/web/src/routes/todos.tsx",
        "@/features/todos",
        "../features/todos",
        "../features/todos/index",
        "../features/todos/index.ts",
        "@repo/ui/components/button",
        "../components/shared/not-found",
      ),
    ).toEqual([]);
  });

  it("refuses a route's import of a file inside a feature, by alias or by path", () => {
    expect(
      refused("apps/web/src/routes/todos.tsx", "@/features/todos/todos-screen", "../features/todos/components/todo-row"),
    ).toEqual(['"@/features/todos/todos-screen"', '"../features/todos/components/todo-row"']);
  });

  it("refuses Expo's routes, app components and other features alike", () => {
    expect(refused("apps/mobile/src/app/todos/index.tsx", "../../features/todos/todos-screen")).toHaveLength(1);
    expect(refused("apps/admin/src/components/layouts/shell.tsx", "@/features/todos/hooks/use-mark-todo")).toHaveLength(1);
    expect(refused("apps/mobile/src/features/home/card.tsx", "../toast/facade", "../toast")).toEqual(['"../toast/facade"']);
  });

  it("leaves a feature's imports of its own files alone, by path or by alias", () => {
    expect(
      refused(
        "apps/web/src/features/todos/components/todo-row.tsx",
        "../hooks/use-mark-todo",
        "./todo-lock",
        "@/features/todos/models/todos-search",
      ),
    ).toEqual([]);
  });

  it("checks only the code of the apps that have features, so their tests and other workspaces may reach inside", () => {
    expect(refused("apps/web/src/__tests__/routes/todos.test.tsx", "../../features/todos/application/todo-keys")).toEqual([]);
    expect(refused("apps/admin/src/features/showcase/__tests__/catalog.test.tsx", "@/features/todos/todos-screen")).toEqual([]);
    expect(refused("apps/api/src/main.ts", "./features/todos/inside")).toEqual([]);
    expect(refused("packages/query/src/index.ts", "./features/todos/inside")).toEqual([]);
  });

  it("explains the rule, the reason and the public entry to use instead", () => {
    const [violation] = checkFeatureImports(
      "apps/web/src/routes/todos.tsx",
      'import { TodosScreen } from "@/features/todos/todos-screen";',
    );

    expect(violation === undefined ? [] : explain(violation)).toEqual([
      '✗ apps/web/src/routes/todos.tsx: imports "@/features/todos/todos-screen", a file inside the todos feature.',
      "  Rule: rule 60 §4.5, check 4 (no cross-feature deep import): code outside a feature uses only its public entry, index.ts.",
      "  Why: todos can then reorganise its files without breaking the routes and features that use it, and its index.ts says what it offers.",
      '  Instead: import it from "@/features/todos" or a relative path to the folder (its index.ts), and export it there if it is meant to be used outside the feature.',
    ]);
  });
});
