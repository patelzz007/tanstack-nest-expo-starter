import { join } from 'node:path';

import { run } from './cli.ts';
import { createContext } from './context.ts';

const root = join(import.meta.dirname, '../../..');

process.exitCode = await run(process.argv.slice(2), createContext(root));
