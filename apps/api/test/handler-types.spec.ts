import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import ts from "typescript";

const API = fileURLToPath(new URL("..", import.meta.url));
/** A file that exists only for the compiler, in a folder from which the imports below resolve. */
const VIRTUAL_FILE = `${API}src/virtual.controller.ts`;

const HEADER = `
import { Controller, Headers } from "@nestjs/common";
import { contract, defineUpload, item, type Page, type Todo } from "@repo/contracts";
import { type Observable, of } from "rxjs";
import { z } from "zod";
import { HttpHandler } from "./platform/contract/http-handler.decorator.js";
import { StreamHandler } from "./platform/contract/stream-handler.decorator.js";
import { type UploadedFile, UploadHandler } from "./platform/contract/upload-handler.decorator.js";

const { todos } = contract;
const upload = defineUpload({ path: "/u", input: {}, file: { mimeTypes: ["image/png"], maxBytes: 1 }, output: item(z.string()) });
declare const todo: Todo;
`;

const CONFIG_FILE = `${API}tsconfig.json`;
const config = ts.parseJsonConfigFileContent(
  ts.readConfigFile(CONFIG_FILE, ts.sys.readFile).config,
  ts.sys,
  API,
  undefined,
  // Lets the compiler find `@types` beside this file, whichever folder the tests are started from.
  CONFIG_FILE,
);
const options: ts.CompilerOptions = { ...config.options, noEmit: true, incremental: false };
/** Kept between compilations, because reading the libraries is what takes the time. */
const sources = new Map<string, ts.SourceFile | undefined>();
let previous: ts.Program | undefined;

/** Compiles a controller with one handler and returns the errors. */
function compile(handler: string): string[] {
  const code = `${HEADER}\n@Controller()\nexport class VirtualController {\n${handler}\n}\n`;
  const host = ts.createCompilerHost(options);
  const { fileExists, getSourceFile } = host;
  host.fileExists = (file): boolean => file === VIRTUAL_FILE || fileExists(file);
  host.readFile = (file): string => (file === VIRTUAL_FILE ? code : readFileSync(file, "utf8"));
  host.getSourceFile = (file, target, ...rest): ts.SourceFile | undefined => {
    if (file === VIRTUAL_FILE) return ts.createSourceFile(file, code, target);
    if (!sources.has(file)) sources.set(file, getSourceFile(file, target, ...rest));
    return sources.get(file);
  };
  previous = ts.createProgram([VIRTUAL_FILE], options, host, previous);

  return ts.getPreEmitDiagnostics(previous).map(({ messageText }) => ts.flattenDiagnosticMessageText(messageText, "\n"));
}

describe("handlers that match their contract", () => {
  it.each([
    "@HttpHandler(todos.byId) public ok({ params }: { params: { id: string } }): Todo { return { ...todo, id: params.id }; }",
    "@HttpHandler(todos.byId) public async ok(): Promise<Todo> { return todo; }",
    "@HttpHandler(todos.byId) public ok(input: { params: { id: string } }, @Headers() headers: Record<string, string>): Todo { return todo; }",
    "@HttpHandler(todos.list) public ok({ query }: { query: { limit: number } }): Page<Todo> { return { data: [], meta: { nextCursor: null, limit: query.limit } }; }",
    "@StreamHandler(todos.changes) public ok(): Observable<{ type: 'todo.created.v1'; todo: Todo }> { return of({ type: 'todo.created.v1', todo }); }",
    "@UploadHandler(upload) public ok(_: object, file: UploadedFile): string { return file.name; }",
  ])("compile: %s", (handler) => {
    expect(compile(handler)).toEqual([]);
  });
});

describe("handlers that do not match their contract", () => {
  it.each([
    {
      wrong: "a parameter of another type",
      handler: "@HttpHandler(todos.byId) public no(input: { params: { id: number } }): Todo { return todo; }",
    },
    {
      wrong: "a part the endpoint does not have",
      handler: "@HttpHandler(todos.byId) public no(input: { body: string }): Todo { return todo; }",
    },
    { wrong: "another output", handler: "@HttpHandler(todos.byId) public no(): string { return ''; }" },
    {
      wrong: "an output that lacks a field",
      handler: "@HttpHandler(todos.byId) public async no(): Promise<Omit<Todo, 'done'>> { return todo; }",
    },
    { wrong: "an item for a page", handler: "@HttpHandler(todos.list) public no(): Todo { return todo; }" },
    {
      wrong: "a wrong input beside another parameter",
      handler:
        "@HttpHandler(todos.byId) public no(input: { params: { id: number } }, @Headers() headers: object): Todo { return todo; }",
    },
    { wrong: "another event", handler: "@StreamHandler(todos.changes) public no(): Observable<Todo> { return of(todo); }" },
    { wrong: "a stream bound as a request", handler: "@HttpHandler(todos.changes) public no(): Todo { return todo; }" },
    {
      wrong: "a request bound as a stream",
      handler: "@StreamHandler(todos.byId) public no(): Observable<Todo> { return of(todo); }",
    },
    { wrong: "an upload with another output", handler: "@UploadHandler(upload) public no(): number { return 1; }" },
    {
      wrong: "an upload with another file",
      handler: "@UploadHandler(upload) public no(_: object, file: string): string { return file; }",
    },
  ])("do not compile: $wrong", ({ handler }) => {
    const errors = compile(handler);

    expect(errors).not.toEqual([]);
    // The mismatch itself, not a mistake in this test.
    expect(errors.join("\n")).toMatch(/not assignable to|No overload matches/);
  });
});
