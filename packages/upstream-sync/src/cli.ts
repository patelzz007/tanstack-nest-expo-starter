import { z } from 'zod';

import { add } from './add.ts';
import { folders, readManifest, type Context } from './context.ts';
import { listFiles } from './files.ts';
import { record, type RecordReport } from './record.ts';
import { update } from './update.ts';

const CommandSchema = z.enum(['snapshot', 'update', 'add']);
const USAGE = 'Usage: upstream-sync <snapshot | update | add <item>...>';

/** Prints each non-empty group of a report, listing the files of the groups worth reading. */
function print(context: Context, report: Record<string, string[]>, listed: string[]): void {
  for (const [group, paths] of Object.entries(report)) {
    context.log(`${group}: ${paths.length}`);
    if (listed.includes(group)) paths.forEach((path) => context.log(`  ${path}`));
  }
}

/** Prints what `record` found. */
function printRecord(context: Context, report: RecordReport): void {
  print(context, { ...report }, ['differing', 'unmapped']);
}

/**
 * Runs one command and returns the exit code. `update` fails while conflicts are left, so that a
 * script cannot mistake it for a finished update.
 */
export async function run(args: string[], context: Context): Promise<number> {
  const [first, ...rest] = args.filter((argument) => argument !== '--');
  const command = CommandSchema.safeParse(first);

  if (!command.success || (command.data === 'add' && rest.length === 0)) {
    context.log(USAGE);
    return 1;
  }

  if (command.data === 'add') {
    printRecord(context, await add(context, rest));
    return 0;
  }

  if (command.data === 'snapshot') {
    // A new base would hide every upstream change made since the old one.
    if (Object.keys(readManifest(context)).length > 0) {
      context.log('There is a snapshot already. Use `update` to bring it up to date.');
      return 1;
    }
    printRecord(context, await record(context, listFiles(folders(context).src)));
    return 0;
  }

  const report = await update(context);
  print(context, { ...report }, Object.keys(report));
  return report.conflicted.length + report.unresolved.length > 0 ? 1 : 0;
}
