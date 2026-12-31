import ts from "typescript";

import type { Violation } from "./violation.ts";

const CONTRACT_SOURCE = /^packages\/contracts\/src\/.+\.ts$/;
/** The frontends, whose code must take the API's schemas from @repo/contracts. */
const FRONTEND_SOURCE = /^apps\/(?:web|admin|mobile|docs)\/src\/.+\.tsx?$/;
const SCHEMA_NAME = /Schema$/;

/** The names of the schemas one file of @repo/contracts exports, each with the file. */
export function contractSchemas(file: string, source: string): Map<string, string> {
  const names = new Map<string, string>();
  if (!CONTRACT_SOURCE.test(file)) return names;

  for (const statement of ts.createSourceFile(file, source, ts.ScriptTarget.Latest).statements) {
    if (!ts.isVariableStatement(statement)) continue;
    if (!statement.modifiers?.some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword)) continue;
    for (const { name } of statement.declarationList.declarations) {
      if (ts.isIdentifier(name) && SCHEMA_NAME.test(name.text)) names.set(name.text, file);
    }
  }

  return names;
}

/** Whether a value only names another one, as `const TodoSchema = contracts.TodoSchema` does: that copies nothing. */
function isAlias(value: ts.Expression): boolean {
  return ts.isIdentifier(value) || ts.isPropertyAccessExpression(value);
}

/**
 * Check 7 of rule 60: a frontend must not declare a schema under the name of one that @repo/contracts exports. A second
 * schema for one payload drifts from the first. Schemas of its own, such as a route's search parameters, keep their own
 * names and are allowed.
 */
export function checkContractCopies(file: string, source: string, schemas: Map<string, string>): Violation[] {
  if (!FRONTEND_SOURCE.test(file)) return [];
  // Most files name no contract schema; reading them as text is much cheaper than parsing them.
  if (![...schemas.keys()].some((name) => source.includes(name))) return [];
  const violations: Violation[] = [];

  /** Reports each declaration that shadows a contract schema. */
  const visit = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && !isAlias(node.initializer)) {
      const contract = schemas.get(node.name.text);
      if (contract !== undefined) {
        violations.push({
          file,
          problem: `declares ${node.name.text}, a schema that @repo/contracts already exports (${contract}).`,
          rule: "rule 60 §7.3, check 7 (no duplicate API contract schema): the API's request and response schemas live only in @repo/contracts.",
          why: "two schemas for one payload drift apart, and the client then accepts or sends what the API refuses.",
          instead: `import { ${node.name.text} } from "@repo/contracts". For fields only the screen has, extend it under another name (${node.name.text}.extend({ ... })) and map the result to the contract's type.`,
        });
      }
    }
    node.forEachChild(visit);
  };
  visit(ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true));

  return violations;
}
