// The shadcn CLI writes ReUI items to components/reui and logos to components/ui/svgs.
// This moves both into components/ (ReUI versions win) and rewrites the imports.
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const src = join(import.meta.dirname, '..', 'src');
const components = join(src, 'components');

const move = (from, to) => {
  if (!existsSync(from)) return;
  cpSync(from, to, { recursive: true, force: true });
  rmSync(from, { recursive: true });
};

move(join(components, 'reui'), components);
move(join(components, 'ui', 'svgs'), join(components, 'svgs'));
rmSync(join(components, 'ui'), { recursive: true, force: true });

for (const file of readdirSync(src, { recursive: true })) {
  if (!/\.tsx?$/.test(file)) continue;

  const path = join(src, file);
  const code = readFileSync(path, 'utf8');
  const next = code
    .replaceAll('components/reui/', 'components/')
    .replaceAll('components/ui/svgs/', 'components/svgs/');

  if (next !== code) writeFileSync(path, next);
}
