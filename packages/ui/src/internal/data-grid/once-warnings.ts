// Every warning goes through `GridWarnings` once per grid (architecture §8), however often the grid renders. A
// warning is its code, subject and message: one subject can have several problems, such as two bad measures of one
// aggregation, and each is reported. This adapter wraps the consumer's port and forgets nothing until the grid unmounts.

import type { GridWarning, GridWarnings } from "@repo/ui-kit-logic";

/** `warnings`, passing each code, subject and message on the first time only. */
export function onceGridWarnings(warnings: GridWarnings): GridWarnings {
  const seen = new Set<string>();
  return {
    warn: (warning: GridWarning): void => {
      const key = `${warning.code}\u0000${warning.subject}\u0000${warning.message}`;
      if (seen.has(key)) return;
      seen.add(key);
      warnings.warn(warning);
    },
  };
}
