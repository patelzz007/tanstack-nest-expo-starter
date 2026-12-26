// Fails when a low-level component, hook or lib file writes `any`, `unknown` or `never`.
// Demo files (components/examples) are not checked.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import ts from 'typescript';

const src = join(import.meta.dirname, '..', 'src');
const banned = new Map([
  [ts.SyntaxKind.AnyKeyword, 'any'],
  [ts.SyntaxKind.UnknownKeyword, 'unknown'],
  [ts.SyntaxKind.NeverKeyword, 'never'],
]);
const only = process.argv[2] ?? '';
let count = 0;

for (const file of readdirSync(src, { recursive: true })) {
  if (!/\.tsx?$/.test(file) || file.startsWith('components/examples')) continue;
  if (!file.includes(only)) continue;

  const source = ts.createSourceFile(
    file,
    readFileSync(join(src, file), 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  const visit = (node) => {
    const name = banned.get(node.kind);
    if (name) {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart());
      console.log(`${file}:${line + 1} ${name}`);
      count++;
    }
    node.forEachChild(visit);
  };
  visit(source);
}

console.log(`${count} banned type(s)`);
process.exit(count ? 1 : 0);
