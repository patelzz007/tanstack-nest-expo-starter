// Benchmarks of the preferences at their largest (answer 46, spec §5.11): 500 columns, the most a document holds. A
// legacy (version 0) document migrated, a stored version 1 document read back from text, and a document reconciled
// with a grid whose columns changed (50 gone, 50 new). Results in packages/ui/docs/data-grid/PERFORMANCE.md.

import { describe } from "vite-plus/test";

import { benchmark } from "../../../../test/data-grid/bench-fixtures";
import { parseStoredGridPreferences, serializeGridPreferences } from "../preferences-codec";
import { GRID_PREFERENCES_MAX_COLUMNS, type GridPreferences } from "../preferences-document";
import type { PreferencesJsonValue } from "../preferences-json";
import { migrateGridPreferences } from "../preferences-migrations";
import { reconcileGridPreferences } from "../preferences-reconcile";

const COLUMNS = GRID_PREFERENCES_MAX_COLUMNS;
const CONTEXT = { gridId: "orders", userId: null };
const ids = Array.from({ length: COLUMNS }, (_, index: number): string => `column-${String(index)}`);

/** The old DataTable's stored shape, with every column sized, shown or hidden, and ordered. */
const LEGACY: PreferencesJsonValue = {
  columnOrder: ids.toReversed(),
  columnSizing: Object.fromEntries(ids.map((id: string, index: number): [string, number] => [id, 80 + (index % 200)])),
  columnVisibility: Object.fromEntries(ids.map((id: string, index: number): [string, boolean] => [id, index % 3 !== 0])),
  columnPinning: { start: ids.slice(0, 3), end: ids.slice(-2) },
  sorting: ids.slice(0, 10).map((id: string, index: number) => ({ id, desc: index % 2 === 0 })),
  density: "comfortable",
  pageSize: 100,
};

/** The current document, every one of the 500 columns named in each part. */
function currentDocument(): GridPreferences {
  const migrated = migrateGridPreferences(LEGACY, CONTEXT);
  if (!migrated.ok) throw new Error(`the legacy fixture did not migrate: ${migrated.failure}`);
  return migrated.preferences;
}

describe("preferences, 500 columns", () => {
  const current = currentDocument();
  const stored = serializeGridPreferences(current);
  // The grid lost its first 50 columns and gained 50 new ones.
  const changed = [...ids.slice(50), ...Array.from({ length: 50 }, (_, index: number): string => `new-${String(index)}`)];

  benchmark("migrate a legacy document (version 0 to 1)", () => void migrateGridPreferences(LEGACY, CONTEXT), COLUMNS);
  benchmark(
    "read a stored document back (parse, validate, migrate)",
    () => void parseStoredGridPreferences(stored, CONTEXT),
    COLUMNS,
  );
  benchmark(
    "reconcile with the grid's columns (50 gone, 50 new)",
    () => void reconcileGridPreferences(current, changed),
    COLUMNS,
  );
});
