import { describe, expect, it } from "vite-plus/test";

import { checkContractCopies, contractSchemas } from "../src/contracts.ts";

const CONTRACTS = `
import { z } from "zod";
export const TodoSchema = z.object({ id: z.string() });
export const TodoIdSchema = z.uuid(), TitleSchema = z.string();
const PrivateSchema = z.string();
export const DEFAULT_SORT = "createdAt";
export type Todo = z.infer<typeof TodoSchema>;
export function compareTodos(): number { return 0; }
`;

const schemas = contractSchemas("packages/contracts/src/todos.ts", CONTRACTS);

describe("contractSchemas", () => {
  it("names the schemas the contracts export, and nothing else", () => {
    expect(Object.fromEntries(schemas)).toEqual({
      TodoSchema: "packages/contracts/src/todos.ts",
      TodoIdSchema: "packages/contracts/src/todos.ts",
      TitleSchema: "packages/contracts/src/todos.ts",
    });
  });

  it("reads only the sources of @repo/contracts", () => {
    expect(contractSchemas("packages/contracts/test/todos.test.ts", CONTRACTS).size).toBe(0);
    expect(contractSchemas("apps/web/src/todos.ts", CONTRACTS).size).toBe(0);
  });
});

describe("checkContractCopies", () => {
  it("refuses a frontend's own schema under a contract's name, at any depth", () => {
    const source = `
      const TodoSchema = z.object({ id: z.string(), title: z.string() });
      export function screen(): void { const TitleSchema = z.string().min(1); }
    `;

    expect(
      checkContractCopies("apps/admin/src/features/todos/todo-row.tsx", source, schemas).map(({ problem }) => problem),
    ).toEqual([
      "declares TodoSchema, a schema that @repo/contracts already exports (packages/contracts/src/todos.ts).",
      "declares TitleSchema, a schema that @repo/contracts already exports (packages/contracts/src/todos.ts).",
    ]);
  });

  it("allows schemas of the frontend's own, an alias of the contract's and an import", () => {
    const source = `
      import { TodoSchema } from "@repo/contracts";
      const TodosSearchSchema = TodoSchema.pick({ id: true });
      const TodoIdSchema = contracts.TodoIdSchema;
      const TitleSchema = TodoSchema;
      let pending;
    `;

    expect(checkContractCopies("apps/web/src/routes/todos.tsx", source, schemas)).toEqual([]);
  });

  it("checks only the frontends' sources", () => {
    const source = "const TodoSchema = z.object({});";

    expect(checkContractCopies("apps/api/src/todos.ts", source, schemas)).toEqual([]);
    expect(checkContractCopies("apps/web/test/todos.test.ts", source, schemas)).toEqual([]);
    expect(checkContractCopies("apps/mobile/src/todos.ts", source, schemas)).toHaveLength(1);
    expect(checkContractCopies("apps/docs/src/todos.ts", "const Other = 1;", schemas)).toEqual([]);
  });

  it("says why, and how to add fields only the screen has", () => {
    const [violation] = checkContractCopies("apps/web/src/a.ts", "const TodoSchema = z.object({});", schemas);

    expect(violation?.instead).toBe(
      'import { TodoSchema } from "@repo/contracts". For fields only the screen has, extend it under another name (TodoSchema.extend({ ... })) and map the result to the contract\'s type.',
    );
  });
});
