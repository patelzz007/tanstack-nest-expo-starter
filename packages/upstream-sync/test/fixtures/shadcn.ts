/**
 * Stands in for the shadcn CLI, with no network: `add <item.json>... -c <project>` writes the
 * items into a project, and `add <name>` installs a ReUI item into the current folder.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { ItemSchema } from '../../src/schemas.ts';

/** Writes a file and its folders. */
function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

const args = process.argv.slice(2).filter((argument) => argument !== 'add');
const flag = args.indexOf('-c');

if (args.includes('broken')) process.exit(1);

if (flag === -1) {
  for (const name of args) {
    write(
      join('src/components/reui', `${name}.tsx`),
      `import '@repo/ui/components/reui/${name}';\n`,
    );
  }
} else {
  const project = args.at(flag + 1) ?? '';
  for (const input of args.filter((argument) => argument.endsWith('.json'))) {
    for (const file of ItemSchema.parse(JSON.parse(readFileSync(input, 'utf8'))).files) {
      const target = file.target ?? join('components', basename(file.path));
      write(join(project, 'src', target), file.content ?? '');
    }
  }
}
