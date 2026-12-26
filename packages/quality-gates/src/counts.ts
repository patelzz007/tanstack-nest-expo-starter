import { z } from 'zod';

/** Problem counts per file, then per rule. The shape of both committed baselines. */
export const CountsSchema = z.record(z.string(), z.record(z.string(), z.number().int().positive()));

export type Counts = z.infer<typeof CountsSchema>;

export interface Comparison {
  readonly increased: string[];
  readonly decreased: string[];
}

/**
 * Lists every file and rule whose count differs from the baseline. A file the baseline does not
 * know is compared with zero, which is what requires new files to be clean.
 */
export function compare(baseline: Counts, current: Counts): Comparison {
  const increased: string[] = [];
  const decreased: string[] = [];
  const files = [...new Set([...Object.keys(baseline), ...Object.keys(current)])].toSorted();

  for (const file of files) {
    const before = baseline[file] ?? {};
    const after = current[file] ?? {};

    for (const rule of new Set([...Object.keys(before), ...Object.keys(after)])) {
      const was = before[rule] ?? 0;
      const is = after[rule] ?? 0;

      if (is === was) continue;
      (is > was ? increased : decreased).push(`${file} ${rule}: ${was} -> ${is}`);
    }
  }

  return { increased, decreased };
}
