# @repo/contracts

Every endpoint of the API, described once: method, path, input and output. The NestJS handlers, the client in
`@repo/query`, the `/api` proxy, the batch endpoint and Swagger are all derived from it.

It runs on Node, in browsers and on phones, and depends on `zod` only. Keep NestJS, React and anything secret out of it.

## Structure

| Import                  | Contains                                                              | Who may import it                              |
| ----------------------- | --------------------------------------------------------------------- | ---------------------------------------------- |
| `@repo/contracts`       | `contract`, the schemas and types, envelopes, error codes, pagination | Everyone                                       |
| `@repo/contracts/admin` | `adminContract` and the admin key's header                            | The API, the admin app and `@repo/query/admin` |

| File               | Look here for                                                                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `contract.ts`      | The list of endpoints                                                                                                                                                    |
| `todos.ts`         | An example of a resource's schemas                                                                                                                                       |
| `auth.ts`          | The auth schemas: email, name, password and its four rules, session, roles, providers, every auth form's input, `ReturnToSchema`                                         |
| `endpoint.ts`      | `defineHttp`, `defineStream`, `defineUpload`, `defineDownload` (a file, such as a CSV export) and the types of an endpoint                                               |
| `envelope.ts`      | `item(schema)` for one value, `page(schema)` for a list                                                                                                                  |
| `pagination.ts`    | Cursor pages, and numbered pages with sorting                                                                                                                            |
| `grid.ts`          | The data grid's query (sorting with null order, a filter tree bounded in depth and size, search, offset or cursor pages, grouping) and its page (#51)                    |
| `grid-contract.ts` | `gridContract`: the todos' grid endpoints (pages, facets, CSV export, bulk update and remove by selection scope) and the generated records of the million-row test (#51) |
| `error.ts`         | The error codes and the HTTP status of each                                                                                                                              |

## Getting started

```sh
pnpm --filter @repo/contracts build
pnpm --filter @repo/contracts test
```

The apps use the build in `dist`. `pnpm dev` rebuilds it when you save.

```ts
import { contract, type EndpointRequestInput, type Todo } from "@repo/contracts";

contract.todos.byId.path; // "/todos/:id"
type Input = EndpointRequestInput<typeof contract.todos.update>; // { params: { id }, body: { title?, done? } }
```

[Add a resource](../../docs/guides/add-a-resource.md) goes through a new endpoint step by step.

## Key conventions

- **Inputs are `z.strictObject`**, so a misspelled field is refused instead of ignored.
- **Outputs are `z.object`**. Fields that they do not name are dropped before the answer is sent.
- **Outputs do not transform.** The value must be the same before and after parsing, because the API has to write what the
  client reads. Send moments as epoch milliseconds, not as a `Date`.
- **`queueable`** says whether a phone may keep a change until it is online. `false` for reads, and for anything that has
  to happen now.
- **Only add, and only optional fields.** Installed apps keep the contract they were built with, and refuse an answer that
  lacks a field they expect.
- Events carry their version in their name, such as `todo.created.v1`.

`auth.ts` has no endpoints yet: the auth screens check what is typed with its schemas, and are not connected to a
server until the API's auth endpoints exist (#33, #41). `PASSWORD_RULES` and `checkPassword(password)` give each rule's label and whether it is met, for the
checklist under a new password; `PasswordSchema` reports one issue per rule that fails. `ReturnToSchema` accepts only a
path on the same site, outside `/auth`, of at most 2048 characters, as written and once decoded.

Why it is a package: [ADR-0002](../../docs/decisions/ADR-0002-contracts-package.md). The rules for TypeScript and Zod are in
[rules](../../rules/README.md).

This package reads no environment variables.
