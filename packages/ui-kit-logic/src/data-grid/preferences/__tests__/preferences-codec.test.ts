import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { preferencesArbitrary } from "../../../../test/data-grid/preferences-arbitraries";
import {
  GRID_PREFERENCES_MAX_STORED_LENGTH,
  parseStoredGridPreferences,
  parseStoredJson,
  serializeGridPreferences,
} from "../preferences-codec";
import { createDefaultGridPreferences } from "../preferences-document";
import { PREFERENCES_WARNING_CODES } from "../preferences-warnings";

const USERS = { gridId: "users", userId: null };

describe("parseStoredJson", () => {
  it("reads bounded JSON", () => {
    expect(parseStoredJson('{"a":[1,true,null,"x"]}')).toEqual({ ok: true, value: { a: [1, true, null, "x"] } });
  });

  it.each([
    ["corrupted-json", "{not json"],
    ["corrupted-json", ""],
    ["unrecognised", `${"[".repeat(5000)}${"]".repeat(5000)}`],
    ["too-large", `"${"x".repeat(GRID_PREFERENCES_MAX_STORED_LENGTH)}"`],
  ])("refuses as %s: %s", (reason, text) => {
    expect(parseStoredJson(text)).toEqual({ ok: false, reason });
  });
});

describe("parseStoredGridPreferences", () => {
  it("reads a stored current document", () => {
    const preferences = { ...createDefaultGridPreferences({ gridId: "users" }), pageSize: 50 };

    expect(parseStoredGridPreferences(serializeGridPreferences(preferences), USERS)).toEqual({
      preferences,
      migratedFrom: null,
      warnings: [],
    });
  });

  it("reads today's DataTable entry, migrated from version 0", () => {
    const result = parseStoredGridPreferences('{"density":"comfortable","pageSize":20}', USERS);

    expect(result.migratedFrom).toBe(0);
    expect(result.preferences?.density).toBe("default");
    expect(result.warnings).toEqual([]);
  });

  it.each([
    ["corrupted JSON", "{", "is not JSON"],
    ["a value that is not ours", "[1]", "is not a preferences document"],
    ["a newer document", '{"version":9}', "newer version"],
    ["another grid's document", serializeGridPreferences(createDefaultGridPreferences({ gridId: "orders" })), "another grid"],
    ["an invalid document", '{"version":1,"gridId":"users"}', "not valid"],
  ])("discards %s with a warning, never a crash", (_name, text, because) => {
    const result = parseStoredGridPreferences(text, USERS);

    expect(result.preferences).toBeNull();
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings.at(0)?.code).toBe(PREFERENCES_WARNING_CODES.discarded);
    expect(result.warnings.at(0)?.message).toContain('grid "users"');
    expect(result.warnings.at(0)?.message).toContain(because);
  });

  it("round-trips every valid document: serialise, then parse, gives it back", () => {
    fc.assert(
      fc.property(preferencesArbitrary, (preferences) => {
        const text = serializeGridPreferences(preferences);

        expect(parseStoredGridPreferences(text, { gridId: preferences.gridId, userId: preferences.userId })).toEqual({
          preferences,
          migratedFrom: null,
          warnings: [],
        });
      }),
    );
  });
});
