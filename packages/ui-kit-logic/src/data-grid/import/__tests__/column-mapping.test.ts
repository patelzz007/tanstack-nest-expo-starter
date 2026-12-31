import { describe, expect, it } from "vite-plus/test";

import { DuplicateIdError } from "../../export/table-document";
import { checkMapping, normalizedName, suggestMapping, type ImportField } from "../column-mapping";
import { CONTACT_FIELDS } from "./import-fixtures";

describe("normalizedName", () => {
  it("ignores case, accents, spaces and punctuation", () => {
    expect(normalizedName(" E-Mail ")).toBe("email");
    expect(normalizedName("Nombre Completo")).toBe("nombrecompleto");
    expect(normalizedName("Café_No.")).toBe("cafeno");
  });
});

describe("suggestMapping", () => {
  it("matches headers or keys to ids, labels and aliases, using each column once", () => {
    const mapping = suggestMapping(
      { headers: ["Full Name", "E-mail", "Mail", "x"], keys: ["Full Name", "E-mail", "Mail", "joinedAt"] },
      CONTACT_FIELDS,
    );
    expect(mapping).toEqual([
      { fieldId: "email", source: 1 },
      { fieldId: "name", source: 0 },
      { fieldId: "age", source: null },
      { fieldId: "active", source: null },
      { fieldId: "joinedAt", source: 3 },
    ]);
  });

  it("never matches an empty name, and throws for duplicate field ids", () => {
    expect(suggestMapping({ headers: ["!!!"], keys: ["!!!"] }, [{ id: "a", label: "?", type: "text" }])).toEqual([
      { fieldId: "a", source: null },
    ]);
    const twice: ImportField[] = [
      { id: "a", label: "A", type: "text" },
      { id: "a", label: "B", type: "text" },
    ];
    expect(() => suggestMapping({ headers: [], keys: [] }, twice)).toThrow(DuplicateIdError);
    expect(() => checkMapping([], twice, 0)).toThrow(DuplicateIdError);
  });
});

describe("checkMapping", () => {
  it("resolves every field, unmapped ones to nothing", () => {
    const checked = checkMapping([{ fieldId: "email", source: 0 }], CONTACT_FIELDS, 1);
    expect(checked.ok && [...checked.mapping]).toEqual([
      ["email", 0],
      ["name", null],
      ["age", null],
      ["active", null],
      ["joinedAt", null],
    ]);
  });

  it("reports unknown fields, missing columns and unmapped required fields", () => {
    const checked = checkMapping(
      [
        { fieldId: "nope", source: 0 },
        { fieldId: "name", source: 5 },
        { fieldId: "age", source: 0.5 },
        { fieldId: "active", source: -1 },
      ],
      CONTACT_FIELDS,
      2,
    );
    expect(checked.ok ? [] : checked.issues.map((issue) => `${issue.code}:${issue.fieldId}`)).toEqual([
      "unknown-field:nope",
      "source-out-of-range:name",
      "source-out-of-range:age",
      "source-out-of-range:active",
      "required-unmapped:email",
    ]);
  });
});
