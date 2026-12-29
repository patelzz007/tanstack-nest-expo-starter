import { describe, expect, it } from "vite-plus/test";

import { countViolations } from "../src/strict.ts";

describe("countViolations", () => {
  it.each([
    ["any", "let value: any;"],
    ["unknown", "let value: unknown;"],
    ["never", "let value: never;"],
    ["cast", "const value = input as string;"],
    ["cast", "const value = <string>input;"],
    ["as-const", "const value = ['a'] as const;"],
    ["non-null", "const value = input!;"],
    ["non-null", "let value!: string;"],
    ["non-null", "class A { private value!: string; }"],
    ["typeof", "const value = typeof input === 'string';"],
    ["in", "const value = 'key' in input;"],
    ["is-array", "const value = Array.isArray(input);"],
    ["numeric-index", "const value = items[0];"],
    ["zod-escape", "const schema = z.any();"],
    ["return-type", "export function read() { return 1; }"],
    ["return-type", "export const read = () => 1;"],
    ["return-type", "class A { public read() { return 1; } }"],
    ["access-modifier", "class A { value = 1; }"],
    ["access-modifier", "class A { read(): number { return 1; } }"],
    ["suppression", "// @ts-ignore\nconst value = 1;"],
    ["suppression", "/* oxlint-disable-next-line */\nconst value = 1;"],
  ])("reports %s in %j", (rule, source) => {
    expect(countViolations("file.ts", source)).toEqual({ [rule]: 1 });
  });

  it("accepts strict code, type queries, satisfies and local helpers", () => {
    const source = `
      import * as path from 'node:path';
      const config = { retries: 3 } satisfies Config;
      const keyed = lookup[key];
      type Retries = typeof config;
      const local = () => path.join('a', items.at(0));
      export const size: number = 1;
      export const read = (): number => 1;
      export class A {
        public constructor(private readonly value: number) {}
        #hidden = 1;
        static { register(); }
        ;
        public read(): number { return this.value + this.#hidden; }
      }
    `;

    expect(countViolations("file.ts", source)).toEqual({});
  });

  it("ignores suppression text that is not a comment", () => {
    expect(countViolations("file.ts", "const text = '// @ts-ignore';")).toEqual({});
  });

  it("does not require type annotations in JavaScript files", () => {
    const source = "export function read() { return 1; } class A { value = 1; }";

    expect(countViolations("file.mjs", source)).toEqual({});
  });
});
