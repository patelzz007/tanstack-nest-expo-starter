import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { columnIdArbitrary, preferencesArbitrary } from "../../../../test/data-grid/preferences-arbitraries";
import { createDefaultGridPreferences } from "../preferences-document";
import type { PreferencesJsonValue } from "../preferences-json";
import { GRID_PREFERENCES_MIGRATIONS, migrateGridPreferences, type PreferencesMigration } from "../preferences-migrations";

const USERS = { gridId: "users", userId: null };

/** Text as today's DataTable writes it, parsed as a store's text would be. */
function stored(text: string): PreferencesJsonValue {
  return JSON.parse(text);
}

describe("migrateGridPreferences from today's DataTable shape (version 0)", () => {
  it("turns a full saved entry of the old table into version 1", () => {
    // Every field the old DataTable writes, as `JSON.stringify` wrote it under `datatable:v2:default:users`.
    const legacy = stored(
      '{"columnVisibility":{"email":false,"role":true},"pageSize":50,"sorting":[{"id":"name","desc":true},{"id":"email","desc":false}],"columnPinning":{"start":["select"],"end":["actions"]},"columnOrder":["select","name","email","role","actions"],"columnSizing":{"name":240,"email":312.5},"density":"comfortable"}',
    );

    expect(migrateGridPreferences(legacy, USERS)).toEqual({
      ok: true,
      migratedFrom: 0,
      preferences: {
        version: 1,
        gridId: "users",
        userId: null,
        viewId: null,
        columns: {
          order: ["select", "name", "email", "role", "actions"],
          widths: { name: 240, email: 312.5 },
          visibility: { email: false, role: true },
          pinning: { start: ["select"], end: ["actions"] },
        },
        density: "default",
        pageSize: 50,
        sorting: [
          { columnId: "name", direction: "desc", nulls: null },
          { columnId: "email", direction: "asc", nulls: null },
        ],
        filters: [],
        globalSearch: "",
        grouping: [],
        pivot: null,
      },
    });
  });

  it.each([
    ['{"density":"comfortable"}', "default"],
    ['{"density":"compact"}', "compact"],
    ['{"density":"spacious"}', "spacious"],
    ["{}", null],
  ])("renames the density of %s", (text, density) => {
    const result = migrateGridPreferences(stored(text), USERS);

    expect(result.ok && result.preferences.density).toBe(density);
  });

  it("turns the entry a table that only paged wrote into defaults with that page size", () => {
    expect(migrateGridPreferences(stored('{"pageSize":20}'), { gridId: "users", userId: "u-1" })).toEqual({
      ok: true,
      migratedFrom: 0,
      preferences: { ...createDefaultGridPreferences({ gridId: "users", userId: "u-1" }), pageSize: 20 },
    });
  });

  it("keeps each column once when the old table saved one twice", () => {
    const legacy = stored(
      '{"columnOrder":["a","b","a"],"columnPinning":{"start":["a","a"],"end":["a","b"]},"sorting":[{"id":"a","desc":true},{"id":"a","desc":false}]}',
    );
    const result = migrateGridPreferences(legacy, USERS);

    expect(result.ok && result.preferences.columns.order).toEqual(["a", "b"]);
    expect(result.ok && result.preferences.columns.pinning).toEqual({ start: ["a"], end: ["b"] });
    expect(result.ok && result.preferences.sorting).toEqual([{ columnId: "a", direction: "desc", nulls: null }]);
  });

  it("reads half-written pinning as nothing pinned on the missing side", () => {
    const result = migrateGridPreferences(stored('{"columnPinning":{"end":["actions"]}}'), USERS);

    expect(result.ok && result.preferences.columns.pinning).toEqual({ start: [], end: ["actions"] });
  });

  it.each([
    ["a key the old table never wrote", '{"pageSize":20,"theme":"dark"}'],
    ["a density it never had", '{"density":"cosy"}'],
    ["a negative page size", '{"pageSize":-5}'],
    ["a width the current document refuses", '{"columnSizing":{"name":999999}}'],
  ])("refuses %s as invalid", (_name, text) => {
    expect(migrateGridPreferences(stored(text), USERS)).toEqual({ ok: false, failure: "invalid", version: 0 });
  });
});

describe("migrateGridPreferences of other values", () => {
  it("returns a current document unchanged, as not migrated", () => {
    const current = { ...createDefaultGridPreferences({ gridId: "users" }), density: "compact" };

    expect(migrateGridPreferences(current, USERS)).toEqual({ ok: true, preferences: current, migratedFrom: null });
  });

  it.each([
    ["a list", "[1,2]"],
    ["a number", "42"],
    ["text", '"users"'],
    ["null", "null"],
    ["a version that is not a whole number", '{"version":"1"}'],
    ["a negative version", '{"version":-1}'],
  ])("does not recognise %s", (_name, text) => {
    expect(migrateGridPreferences(stored(text), USERS)).toEqual({ ok: false, failure: "unrecognised", version: null });
  });

  it("refuses a document from a newer grid, rather than guessing at it", () => {
    expect(migrateGridPreferences(stored('{"version":2,"gridId":"users"}'), USERS)).toEqual({
      ok: false,
      failure: "newer-version",
      version: 2,
    });
  });

  it("refuses a current document that breaks the schema", () => {
    const broken = { ...createDefaultGridPreferences({ gridId: "users" }), grouping: ["a", "a"] };

    expect(migrateGridPreferences(broken, USERS)).toEqual({ ok: false, failure: "invalid", version: 1 });
  });

  it("refuses another grid's document", () => {
    const orders = createDefaultGridPreferences({ gridId: "orders" });

    expect(migrateGridPreferences(orders, USERS)).toEqual({ ok: false, failure: "other-grid", version: 1 });
  });

  it("refuses a version the chain has no step from", () => {
    const noSteps: readonly PreferencesMigration[] = [];

    expect(migrateGridPreferences(stored('{"pageSize":20}'), USERS, noSteps)).toEqual({
      ok: false,
      failure: "invalid",
      version: 0,
    });
  });

  it("starts the chain at version 0 and ends at the current version", () => {
    expect(GRID_PREFERENCES_MIGRATIONS.map((step) => [step.from, step.to])).toEqual([[0, 1]]);
  });
});

describe("migrateGridPreferences properties", () => {
  const legacyArbitrary = fc.record(
    {
      columnVisibility: fc.dictionary(
        columnIdArbitrary.filter((id) => id !== "__proto__"),
        fc.boolean(),
        { maxKeys: 4 },
      ),
      pageSize: fc.integer({ min: 1, max: 500 }),
      sorting: fc.array(fc.record({ id: columnIdArbitrary, desc: fc.boolean() }), { maxLength: 4 }),
      columnPinning: fc.record(
        { start: fc.array(columnIdArbitrary, { maxLength: 3 }), end: fc.array(columnIdArbitrary, { maxLength: 3 }) },
        { requiredKeys: [] },
      ),
      columnOrder: fc.array(columnIdArbitrary, { maxLength: 6 }),
      columnSizing: fc.dictionary(
        columnIdArbitrary.filter((id) => id !== "__proto__"),
        fc.integer({ min: 1, max: 2000 }),
        {
          maxKeys: 4,
        },
      ),
      density: fc.constantFrom("compact", "comfortable", "spacious"),
    },
    { requiredKeys: [] },
  );

  it("migrates every legacy entry to a valid document, and migrating that again changes nothing", () => {
    fc.assert(
      fc.property(legacyArbitrary, (legacy) => {
        const once = migrateGridPreferences(JSON.parse(JSON.stringify(legacy)), USERS);
        expect(once.ok).toBe(true);
        if (once.ok) {
          expect(migrateGridPreferences(once.preferences, USERS)).toEqual({ ...once, migratedFrom: null });
        }
      }),
    );
  });

  it("is idempotent on every current document", () => {
    fc.assert(
      fc.property(preferencesArbitrary, (preferences) => {
        const context = { gridId: preferences.gridId, userId: preferences.userId };
        const once = migrateGridPreferences(preferences, context);
        const twice = once.ok ? migrateGridPreferences(once.preferences, context) : once;

        expect(twice).toEqual(once);
        expect(once).toEqual({ ok: true, preferences, migratedFrom: null });
      }),
    );
  });
});
