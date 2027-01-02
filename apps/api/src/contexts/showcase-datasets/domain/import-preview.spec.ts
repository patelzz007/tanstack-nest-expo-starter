import { contactGuard } from "./contact-rules.js";
import { guessedMapping, importedValue, linesDataset, previewImport, settableFields } from "./import-preview.js";
import { type DatasetField, ShowcaseDataset } from "./showcase-dataset.js";

/** A field of a kind, as a dataset file names it. */
function field(name: string, kind: DatasetField["kind"], options: readonly string[] | null = null): DatasetField {
  return {
    name,
    kind,
    nullable: kind !== "text",
    sortable: true,
    searchable: false,
    facetable: false,
    editable: false,
    options,
    groupable: false,
    measure: null,
  };
}

/** Customers: an id, a name, an email under the contact rule, a plan of three, a seat count and a place. */
function customers(): ShowcaseDataset {
  return new ShowcaseDataset({
    id: "customers",
    rowId: "id",
    orderField: "place",
    fields: [
      field("id", "text"),
      field("name", "text"),
      field("email", "text"),
      field("plan", "text", ["starter", "team", "business"]),
      field("seats", "number"),
      field("place", "number"),
    ],
    rows: [{ id: "C-1", name: "Ada", email: "ada@example.com", plan: "team", seats: 3, place: 1 }],
    guard: contactGuard,
  });
}

describe("an import's preview", () => {
  it("maps each heading that names a field a new row may be given, without case or spaces", () => {
    const fields = settableFields(customers());
    expect(fields.map((one: DatasetField): string => one.name)).toEqual(["name", "email", "plan", "seats"]);
    expect(guessedMapping([" Name ", "EMAIL", "id", "place", "Notes"], fields)).toEqual(["name", "email", null, null, null]);
  });

  it("reads a cell as its field's kind, and keeps a cell that does not read as text for the check", () => {
    expect(importedValue(field("seats", "number"), " 4 ")).toBe(4);
    expect(importedValue(field("seats", "number"), "four")).toBe("four");
    expect(importedValue(field("at", "instant"), "1700000000000")).toBe(1_700_000_000_000);
    expect(importedValue(field("vip", "boolean"), "true")).toBe(true);
    expect(importedValue(field("vip", "boolean"), "false")).toBe(false);
    expect(importedValue(field("vip", "boolean"), "yes")).toBe("yes");
    expect(importedValue(field("tags", "multi"), " a; ;b ")).toEqual(["a", "b"]);
    expect(importedValue(field("due", "date"), "2027-01-02")).toBe("2027-01-02");
    expect(importedValue(field("name", "text"), "   ")).toBeNull();
    expect(importedValue(undefined, " x ")).toBe("x");
  });

  it("checks every line as an added row would be, and keeps the values of those that will import", () => {
    const text = [
      "name,email,plan,notes",
      "Bo,bo@example.com,starter,first",
      ",cy@example.com,team,no name",
      "Di,not-an-email,business,",
      "Ed,ed@example.com,gold,",
      "Fa,fa@example.com",
    ].join("\n");
    const preview = previewImport(customers(), text, null);

    expect(preview.headings).toEqual(["name", "email", "plan", "notes"]);
    expect(preview.mapping).toEqual(["name", "email", "plan", null]);
    expect(preview.lines).toEqual([
      { id: "line-2", line: 2, cells: ["Bo", "bo@example.com", "starter", "first"], problem: null },
      {
        id: "line-3",
        line: 3,
        cells: ["", "cy@example.com", "team", "no name"],
        problem: { field: "name", message: "This field cannot be empty" },
      },
      {
        id: "line-4",
        line: 4,
        cells: ["Di", "not-an-email", "business", ""],
        problem: { field: "email", message: "This field takes an email address" },
      },
      {
        id: "line-5",
        line: 5,
        cells: ["Ed", "ed@example.com", "gold", ""],
        problem: { field: "plan", message: "This field takes one of its choices" },
      },
      // A short line leaves the rest of its fields empty.
      {
        id: "line-6",
        line: 6,
        cells: ["Fa", "fa@example.com"],
        problem: { field: "plan", message: "This field cannot be empty" },
      },
    ]);
    expect(preview.ready).toEqual([
      new Map([
        ["name", "Bo"],
        ["email", "bo@example.com"],
        ["plan", "starter"],
      ]),
    ]);
  });

  it("reads the lines under the mapping given, and says a field that cannot be set is why", () => {
    const text = "who,mail,tier\nBo,bo@example.com,team";
    expect(previewImport(customers(), text, ["name", "email", "plan"]).ready).toHaveLength(1);
    expect(previewImport(customers(), text, ["name", "email", "id"]).lines.at(0)?.problem).toEqual({
      field: "id",
      message: "The API makes a new row's id",
    });
    expect(previewImport(customers(), "", null)).toEqual({ headings: [], mapping: [], lines: [], ready: [] });
  });

  it("makes the lines a dataset of their own, by id and line, for a grid to page", () => {
    const { lines } = previewImport(customers(), "name\nBo\nCy", null);
    const dataset = linesDataset("customers", lines);
    expect(dataset.id).toBe("customers-import");
    expect(dataset.rows()).toEqual([
      { id: "line-2", line: 2 },
      { id: "line-3", line: 3 },
    ]);
  });
});
