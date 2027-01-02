import { describe, expect, it } from "vite-plus/test";

import { checkContractCopies, checkRowSchemaHomes, contractSchemas } from "../contracts.ts";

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

describe("checkRowSchemaHomes", () => {
  it("refuses a frontend's own schema of a dataset's rows, under either name", () => {
    const source = `
      const INVOICE_ROWS = z.object({ id: z.string() });
      export const FileRowSchema = z.discriminatedUnion("kind", []);
      function read(): void { const LOG_ROWS = z.object({}).passthrough(); }
    `;

    expect(checkRowSchemaHomes("apps/mobile/src/features/showcase/invoices.tsx", source).map(({ problem }) => problem)).toEqual([
      "makes INVOICE_ROWS, its own schema of the rows an API endpoint sends.",
      "makes FileRowSchema, its own schema of the rows an API endpoint sends.",
      "makes LOG_ROWS, its own schema of the rows an API endpoint sends.",
    ]);
  });

  it("allows a contract's row schema imported or aliased, a parser of rows, other schemas and other files", () => {
    const source = `
      import { InvoiceRowSchema } from "@repo/contracts/showcase";
      const ROWS = InvoiceRowSchema;
      const METRIC_ROWS = { parse: (row) => row };
      const SECTION_ROWS = contracts.SectionRowSchema;
      const PARSED_ROWS = rows.map(read);
      const FilterSchema = z.object({});
      let pending;
    `;

    expect(checkRowSchemaHomes("apps/admin/src/features/showcase/invoices.tsx", source)).toEqual([]);
    expect(checkRowSchemaHomes("apps/admin/src/features/showcase/plain.tsx", "const x = 1;")).toEqual([]);
    expect(
      checkRowSchemaHomes("packages/contracts/src/showcase/mobile/mobile-tables.ts", "const A_ROWS = z.object({});"),
    ).toEqual([]);
  });
});
