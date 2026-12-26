import { run } from './run.ts';

process.exitCode = run(process.argv.slice(2), process.cwd(), console.log);
