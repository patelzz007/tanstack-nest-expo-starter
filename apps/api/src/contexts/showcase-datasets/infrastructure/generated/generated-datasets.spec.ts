import { AUDIT_LOG_SIZE, auditEventAt } from "./audit-log.js";
import { clampGeneratedSize, GENERATED_DATASETS, type GeneratedRow } from "./generated-datasets.js";
import { INVENTORY_MANAGER_DEFAULT_SIZE, INVENTORY_MANAGER_MAX_SIZE, inventoryRowAt } from "./inventory-manager.js";
import { PROSPECT_DATABASE_DEFAULT_SIZE, PROSPECT_DATABASE_MAX_SIZE, prospectRowAt } from "./prospect-database.js";
import { rowStream, type SampleRandom, seedOf } from "./sample-random.js";

/** The generator of `id`. */
function generatorOf(id: string): (size: number) => GeneratedRow[] {
  const generator = GENERATED_DATASETS.get(id);
  if (generator === undefined) {
    throw new Error(`No generator for ${id}.`);
  }
  return generator;
}

/** Each dataset: its id, its default and largest sizes, how a row is made, and the admin's hash of all its rows. */
const DATASETS: readonly {
  readonly id: string;
  readonly defaultSize: number;
  readonly maxSize: number;
  readonly rowAt: (random: SampleRandom, index: number) => GeneratedRow;
  /** `seedOf(JSON.stringify(rows))` of the admin showcase's 100,000 rows, in hexadecimal. */
  readonly allRowsHash: string;
}[] = [
  {
    id: "inventory-manager",
    defaultSize: INVENTORY_MANAGER_DEFAULT_SIZE,
    maxSize: INVENTORY_MANAGER_MAX_SIZE,
    rowAt: inventoryRowAt,
    allRowsHash: "7d2b2352",
  },
  {
    id: "prospect-database",
    defaultSize: PROSPECT_DATABASE_DEFAULT_SIZE,
    maxSize: PROSPECT_DATABASE_MAX_SIZE,
    rowAt: prospectRowAt,
    allRowsHash: "3fd9cd3b",
  },
  { id: "audit-log", defaultSize: AUDIT_LOG_SIZE, maxSize: AUDIT_LOG_SIZE, rowAt: auditEventAt, allRowsHash: "90ade62e" },
];

describe("the generated datasets", () => {
  it("are the three too large for JSON", () => {
    expect([...GENERATED_DATASETS.keys()].toSorted()).toEqual(["audit-log", "inventory-manager", "prospect-database"]);
  });

  describe.each(DATASETS)("$id", ({ id, defaultSize, maxSize, rowAt, allRowsHash }) => {
    it("makes all 100,000 rows the admin showcase made, byte for byte", () => {
      const rows = generatorOf(id)(maxSize);
      expect(rows).toHaveLength(100_000);
      expect(seedOf(JSON.stringify(rows)).toString(16).padStart(8, "0")).toBe(allRowsHash);
    });

    it("makes the first rows of every size the same, each from its own seed", () => {
      const generate = generatorOf(id);
      const seven = generate(7);
      expect(seven).toHaveLength(7);
      expect(generate(3)).toEqual(seven.slice(0, 3));
      expect(JSON.stringify(generate(7))).toBe(JSON.stringify(seven));
      expect(seven.at(6)).toEqual(rowAt(rowStream(id, 6), 6));
    });

    it("clamps the size as the admin did: none below zero, whole rows, at most the largest, the default for no number", () => {
      const generate = generatorOf(id);
      expect(generate(0)).toEqual([]);
      expect(generate(-4)).toEqual([]);
      expect(generate(2.9)).toHaveLength(2);
      expect(generate(maxSize + 1)).toHaveLength(maxSize);
      expect(generate(Number.NaN)).toHaveLength(defaultSize);
    });
  });

  it("makes the audit log's 100,000 rows well inside two seconds", () => {
    const started = performance.now();
    generatorOf("audit-log")(AUDIT_LOG_SIZE);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});

describe("clampGeneratedSize", () => {
  it("clamps a size to the rows there are, and falls back for a size that is not a finite number", () => {
    expect(clampGeneratedSize(5, 10, 100)).toBe(5);
    expect(clampGeneratedSize(-1, 10, 100)).toBe(0);
    expect(clampGeneratedSize(7.8, 10, 100)).toBe(7);
    expect(clampGeneratedSize(1e9, 10, 100)).toBe(100);
    expect(clampGeneratedSize(Number.NaN, 10, 100)).toBe(10);
    expect(clampGeneratedSize(Number.POSITIVE_INFINITY, 10, 100)).toBe(10);
  });
});
