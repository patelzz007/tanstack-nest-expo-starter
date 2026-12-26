// Usage: pnpm --filter @repo/ui run add @reui/<name> [...more]
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const cwd = join(import.meta.dirname, '..');
const items = process.argv.slice(2).filter((arg) => arg !== '--');

const { status } = spawnSync('shadcn', ['add', ...items], { cwd, stdio: 'inherit' });

if (status !== 0) process.exit(status ?? 1);

await import('./flatten-reui.mjs');
