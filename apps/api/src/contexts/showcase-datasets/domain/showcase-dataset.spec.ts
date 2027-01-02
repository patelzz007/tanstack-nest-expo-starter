import {
  type DatasetDefinition,
  type DatasetField,
  DatasetDefinitionError,
  type DatasetCellValue,
  type DatasetNewValue,
  ShowcaseDataset,
} from "./showcase-dataset.js";

/** A field of the test dataset. */
function field(name: string, kind: DatasetField["kind"], options: Partial<DatasetField> = {}): DatasetField {
  return {
    name,
    kind,
    nullable: false,
    sortable: true,
    searchable: false,
    facetable: false,
    editable: true,
    options: null,
    groupable: false,
    measure: null,
    ...options,
  };
}

const FIELDS: readonly DatasetField[] = [
  field("id", "text"),
  field("customer", "text", { searchable: true }),
  field("amount", "number"),
  field("dueAt", "instant"),
  field("paid", "boolean"),
  field("note", "text", { nullable: true }),
  field("risk", "text", { editable: false }),
  field("status", "text", { options: ["open", "closed"] }),
];

/** A dataset of two invoices. */
function invoices(): ShowcaseDataset {
  return new ShowcaseDataset({
    id: "invoices",
    rowId: "id",
    fields: FIELDS,
    rows: [
      { id: "INV-1", customer: "Avelo", amount: 100, dueAt: 1, paid: false, note: null, risk: "low", timeline: [1, 2] },
      { id: "INV-2", customer: "Borin", amount: 200, dueAt: 2, paid: true, note: "call", risk: "high", timeline: [] },
    ],
  });
}

describe("ShowcaseDataset", () => {
  it("holds its rows in their stored order, each at version 1", () => {
    const dataset = invoices();

    expect(dataset.size).toBe(2);
    expect(dataset.rows().map((row) => row["id"])).toEqual(["INV-1", "INV-2"]);
    expect(dataset.versionOf("INV-1")).toBe(1);
  });

  it("reads numeric ids as text", () => {
    const dataset = new ShowcaseDataset({ id: "n", rowId: "id", fields: [field("id", "number")], rows: [{ id: 7 }] });

    expect(dataset.change("7", new Map([["id", 8]]), null)).toEqual({
      kind: "rejected",
      issues: new Map([["id", "This field cannot be changed"]]),
    });
  });

  it.each([
    ["two rows share an id", { rowId: "id", rows: [{ id: "A" }, { id: "A" }] }],
    ["a row has no id", { rowId: "id", rows: [{ name: "A" }] }],
    ["a row's id is empty", { rowId: "id", rows: [{ id: null }] }],
    ["a row's id is not text or a number", { rowId: "id", rows: [{ id: [1] }] }],
    ["the id is not a field", { rowId: "key", rows: [] }],
  ])("refuses a definition where %s", (_, { rowId, rows }) => {
    expect(() => new ShowcaseDataset({ id: "bad", rowId, fields: [field("id", "text")], rows })).toThrow(DatasetDefinitionError);
  });

  it("takes a text field other than the id as a tree's parent field, and refuses any other", () => {
    const fields = [field("id", "text"), field("parentId", "text"), field("pages", "number")];
    const tree = new ShowcaseDataset({ id: "tree", rowId: "id", parentField: "parentId", fields, rows: [] });
    expect(tree.parentField).toBe("parentId");
    expect(new ShowcaseDataset({ id: "flat", rowId: "id", fields, rows: [] }).parentField).toBeNull();
    for (const parentField of ["id", "pages", "missing"]) {
      expect(() => new ShowcaseDataset({ id: "bad", rowId: "id", parentField, fields, rows: [] })).toThrow(
        DatasetDefinitionError,
      );
    }
  });

  it("sets editable fields, keeps the others, and moves the version on", () => {
    const dataset = invoices();
    const outcome = dataset.change(
      "INV-1",
      new Map<string, string | number | boolean | null>([
        ["customer", "Avelo Sdn Bhd"],
        ["amount", 150],
        ["dueAt", 5],
        ["paid", true],
        ["note", null],
      ]),
      1,
    );

    expect(outcome).toEqual({ kind: "applied", version: 2 });
    expect(dataset.rows().at(0)).toEqual({
      id: "INV-1",
      customer: "Avelo Sdn Bhd",
      amount: 150,
      dueAt: 5,
      paid: true,
      note: null,
      risk: "low",
      timeline: [1, 2],
    });
    expect(dataset.versionOf("INV-1")).toBe(2);
    expect(dataset.change("INV-1", new Map([["amount", 1]]), null)).toEqual({ kind: "applied", version: 3 });
  });

  it("answers a conflict, changing nothing, when the row moved past the version the editor saw", () => {
    const dataset = invoices();
    dataset.change("INV-2", new Map([["amount", 1]]), null);

    expect(dataset.change("INV-2", new Map([["amount", 5]]), 1)).toEqual({ kind: "conflict", version: 2 });
    expect(dataset.rows().at(1)?.["amount"]).toBe(1);
  });

  it("answers a row it does not hold as missing", () => {
    expect(invoices().change("INV-9", new Map([["amount", 1]]), null)).toEqual({ kind: "missing" });
  });

  it("rejects the whole change, naming each field, when any field is refused", () => {
    const dataset = invoices();
    const outcome = dataset.change(
      "INV-1",
      new Map<string, string | number | boolean | null>([
        ["amount", 5],
        ["customer", 3],
        ["dueAt", "soon"],
        ["paid", "yes"],
        ["note", 4],
        ["risk", "high"],
        ["secret", 1],
        ["id", "INV-3"],
      ]),
      null,
    );

    expect(outcome).toEqual({
      kind: "rejected",
      issues: new Map([
        ["customer", "This field takes text"],
        ["dueAt", "This field takes a number"],
        ["paid", "This field takes true or false"],
        ["note", "This field takes text"],
        ["risk", "This field cannot be changed"],
        ["secret", "This field cannot be changed"],
        ["id", "This field cannot be changed"],
      ]),
    });
    expect(dataset.rows().at(0)?.["amount"]).toBe(100);
    expect(dataset.versionOf("INV-1")).toBe(1);
  });

  it("takes only a choice of a field that has choices", () => {
    const dataset = invoices();

    expect(dataset.change("INV-1", new Map([["status", "closed"]]), null)).toEqual({ kind: "applied", version: 2 });
    expect(dataset.change("INV-1", new Map([["status", "lost"]]), null)).toEqual({
      kind: "rejected",
      issues: new Map([["status", "This field takes one of its choices"]]),
    });
  });

  it("refuses an empty value for a field that must have one", () => {
    expect(invoices().change("INV-1", new Map([["customer", null]]), null)).toEqual({
      kind: "rejected",
      issues: new Map([["customer", "This field cannot be empty"]]),
    });
  });

  it("takes a calendar day for a date field, and never a single value for a list", () => {
    const dataset = new ShowcaseDataset({
      id: "tasks",
      rowId: "id",
      fields: [field("id", "text"), field("dueOn", "date"), field("tags", "multi")],
      rows: [{ id: "T-1", dueOn: "2026-03-07", tags: ["ops"] }],
    });

    expect(dataset.change("T-1", new Map([["dueOn", "2026-12-31"]]), null)).toEqual({ kind: "applied", version: 2 });
    expect(dataset.rows().at(0)?.["dueOn"]).toBe("2026-12-31");
    expect(
      dataset.change(
        "T-1",
        new Map([
          ["dueOn", "2026-13-01"],
          ["tags", "ops"],
        ]),
        null,
      ),
    ).toEqual({
      kind: "rejected",
      issues: new Map([
        ["dueOn", "This field takes a date, as YYYY-MM-DD"],
        ["tags", "This field takes a list of texts"],
      ]),
    });
    expect(dataset.change("T-1", new Map([["tags", ["ops", "urgent"]]]), null)).toEqual({ kind: "applied", version: 3 });
    expect(dataset.rows().at(0)?.["tags"]).toEqual(["ops", "urgent"]);
    expect(dataset.change("T-1", new Map([["dueOn", ["2026-12-31"]]]), null)).toMatchObject({ kind: "rejected" });
  });
});

/** A dataset of tasks with a list field and a nullable note. */
function tasks(rows: DatasetDefinition["rows"] = [{ id: "T-009", title: "Plan", tags: ["ops"], note: null }]): ShowcaseDataset {
  return new ShowcaseDataset({
    id: "tasks",
    rowId: "id",
    fields: [
      field("id", "text"),
      field("title", "text", { editable: false }),
      field("tags", "multi"),
      field("note", "text", { nullable: true }),
    ],
    rows,
  });
}

describe("adding a row", () => {
  it("makes the id after the largest stored one, in as many digits, and fills what is left out", () => {
    const dataset = tasks([
      { id: "T-009", title: "Plan", tags: ["ops"], note: null },
      { id: "T-010", title: "Ship", tags: [], note: null },
      { id: "X-900", title: "Other", tags: [], note: null },
    ]);

    expect(dataset.add(new Map([["title", "Review"]]))).toEqual({ kind: "applied", rowId: "T-011", version: 1 });
    expect(dataset.rows().at(-1)).toEqual({ id: "T-011", title: "Review", tags: [], note: null });
    expect(dataset.versionOf("T-011")).toBe(1);
    expect(dataset.change("T-011", new Map([["note", "soon"]]), 1)).toEqual({ kind: "applied", version: 2 });
  });

  it("takes a list for a list field, copying it", () => {
    const dataset = tasks();
    const tags = ["ops", "risk"];

    expect(
      dataset.add(
        new Map<string, DatasetNewValue>([
          ["title", "Audit"],
          ["tags", tags],
          ["note", "now"],
        ]),
      ),
    ).toEqual({ kind: "applied", rowId: "T-010", version: 1 });
    tags.push("late");
    expect(dataset.rows().at(-1)).toEqual({ id: "T-010", title: "Audit", tags: ["ops", "risk"], note: "now" });
  });

  it("refuses the id, an unknown field, a missing value, one value for a list and a list for one value, adding nothing", () => {
    const dataset = tasks();

    expect(
      dataset.add(
        new Map<string, DatasetNewValue>([
          ["id", "T-100"],
          ["owner", "Aina"],
          ["tags", "ops"],
          ["note", ["a"]],
        ]),
      ),
    ).toEqual({
      kind: "rejected",
      issues: new Map([
        ["id", "The API makes a new row's id"],
        ["owner", "This field cannot be set"],
        ["title", "This field cannot be empty"],
        ["tags", "This field takes a list of texts"],
        ["note", "This field takes one value"],
      ]),
    });
    expect(dataset.size).toBe(1);
  });

  it("numbers a number id after the largest, and names rows of a dataset without numbered ids", () => {
    const numbered = new ShowcaseDataset({ id: "n", rowId: "id", fields: [field("id", "number")], rows: [{ id: 7 }, { id: 3 }] });
    expect(numbered.add(new Map())).toEqual({ kind: "applied", rowId: "8", version: 1 });
    expect(numbered.rows().at(-1)).toEqual({ id: 8 });

    const named = new ShowcaseDataset({ id: "w", rowId: "id", fields: [field("id", "text")], rows: [{ id: "alpha" }] });
    expect(named.add(new Map())).toEqual({ kind: "applied", rowId: "added-1", version: 1 });
    expect(named.add(new Map())).toEqual({ kind: "applied", rowId: "added-2", version: 1 });

    const empty = new ShowcaseDataset({ id: "e", rowId: "id", fields: [field("id", "text")], rows: [] });
    expect(empty.add(new Map())).toEqual({ kind: "applied", rowId: "added-1", version: 1 });
  });
});

describe("removing a row", () => {
  it("removes it at the version seen, keeps the rows after it reachable, and never gives its id again", () => {
    const dataset = tasks([
      { id: "T-001", title: "A", tags: [], note: null },
      { id: "T-002", title: "B", tags: [], note: null },
      { id: "T-003", title: "C", tags: [], note: null },
    ]);
    dataset.change("T-003", new Map([["note", "x"]]), null);

    expect(dataset.remove("T-003", 1)).toEqual({ kind: "conflict", version: 2 });
    expect(dataset.remove("T-002", null)).toEqual({ kind: "applied" });
    expect(dataset.remove("T-002", null)).toEqual({ kind: "missing" });
    expect(dataset.change("T-003", new Map([["note", "y"]]), 2)).toEqual({ kind: "applied", version: 3 });
    expect(dataset.rows().map((row) => row["id"])).toEqual(["T-001", "T-003"]);
    expect(dataset.remove("T-003", 3)).toEqual({ kind: "applied" });
    expect(dataset.add(new Map([["title", "D"]]))).toEqual({ kind: "applied", rowId: "T-004", version: 1 });
  });
});

describe("restoring a removed row and copying a row", () => {
  it("puts a removed row back where it stood, every field as it was, at its next version, and only once", () => {
    const dataset = tasks([
      { id: "T-001", title: "A", tags: [], note: null, extra: [1, 2] },
      { id: "T-002", title: "B", tags: [], note: null },
      { id: "T-003", title: "C", tags: [], note: null },
    ]);
    dataset.change("T-001", new Map([["note", "x"]]), null);
    dataset.remove("T-001", 2);
    dataset.remove("T-003", null);
    dataset.remove("T-002", null);

    expect(dataset.restore("T-002")).toEqual({ kind: "applied", rowId: "T-002", version: 2 });
    expect(dataset.restore("T-003")).toEqual({ kind: "applied", rowId: "T-003", version: 2 });
    expect(dataset.restore("T-001")).toEqual({ kind: "applied", rowId: "T-001", version: 3 });
    expect(dataset.restore("T-001")).toEqual({ kind: "missing" });
    expect(dataset.rows()).toEqual([
      { id: "T-001", title: "A", tags: [], note: "x", extra: [1, 2] },
      { id: "T-002", title: "B", tags: [], note: null },
      { id: "T-003", title: "C", tags: [], note: null },
    ]);
    expect(dataset.change("T-003", new Map([["note", "y"]]), 2)).toEqual({ kind: "applied", version: 3 });
  });

  it("copies every stored field of a row under a new id, with listed fields set, and refuses the id or an unlisted field", () => {
    const dataset = tasks([{ id: "T-001", title: "A", tags: ["ops"], note: null, extra: [1, 2] }]);

    expect(dataset.copy("T-001", new Map([["title", "A (copy)"]]))).toEqual({ kind: "applied", rowId: "T-002", version: 1 });
    expect(dataset.rows().at(1)).toEqual({ id: "T-002", title: "A (copy)", tags: ["ops"], note: null, extra: [1, 2] });
    expect(dataset.copy("T-404", new Map())).toEqual({ kind: "missing" });
    expect(
      dataset.copy(
        "T-001",
        new Map<string, DatasetCellValue>([
          ["id", "X"],
          ["extra", 1],
          ["title", null],
        ]),
      ),
    ).toEqual({
      kind: "rejected",
      issues: new Map([
        ["id", "The API makes a new row's id"],
        ["extra", "This field cannot be set"],
        ["title", "This field cannot be empty"],
      ]),
    });
    const numbered = new ShowcaseDataset({ id: "n", rowId: "id", fields: [field("id", "number")], rows: [{ id: 7 }] });
    expect(numbered.copy("7", new Map())).toEqual({ kind: "applied", rowId: "8", version: 1 });
    expect(numbered.rows().at(1)).toEqual({ id: 8 });
  });
});

describe("changing many rows", () => {
  it("changes each row once, skips rows it does not hold, and moves each version on", () => {
    const dataset = tasks([
      { id: "T-001", title: "A", tags: [], note: null },
      { id: "T-002", title: "B", tags: [], note: null },
    ]);

    expect(dataset.changeMany(["T-001", "T-002", "T-001", "T-404"], new Map([["note", "done"]]))).toEqual({
      kind: "applied",
      changed: 2,
    });
    expect(dataset.rows().map((row) => row["note"])).toEqual(["done", "done"]);
    expect(dataset.versionOf("T-002")).toBe(2);
  });

  it("refuses the whole change when a field is refused", () => {
    const dataset = tasks();

    expect(dataset.changeMany(["T-009"], new Map([["title", "New"]]))).toEqual({
      kind: "rejected",
      issues: new Map([["title", "This field cannot be changed"]]),
    });
    expect(dataset.rows().at(0)?.["title"]).toBe("Plan");
  });
});

/** Four steps, their places stored out of their stored order, and one with no place yet. */
function steps(): ShowcaseDataset {
  return new ShowcaseDataset({
    id: "steps",
    rowId: "id",
    orderField: "place",
    fields: [field("id", "text"), field("name", "text"), field("place", "number", { nullable: true, editable: false })],
    rows: [
      { id: "b", name: "Second", place: 2 },
      { id: "a", name: "First", place: 1 },
      { id: "d", name: "Unplaced", place: null },
      { id: "c", name: "Third", place: 3 },
    ],
  });
}

/** The ids by place, and each row's place. */
function order(dataset: ShowcaseDataset): Record<string, DatasetCellValue> {
  return Object.fromEntries(dataset.rows().map((row): [string, DatasetCellValue] => [String(row["id"]), Number(row["place"])]));
}

/** A dataset of steps whose order field is `orderField`. */
function ordered(orderField: string): DatasetDefinition {
  return {
    id: "steps",
    rowId: "id",
    orderField,
    fields: [field("id", "number"), field("name", "text"), field("place", "number")],
    rows: [],
  };
}

describe("moving a row in the manual order", () => {
  it("puts the row before another, numbers every place again from 1, and moves each changed row on a version", () => {
    const dataset = steps();

    expect(dataset.move("c", "a", 1)).toEqual({ kind: "applied", version: 2 });
    expect(order(dataset)).toEqual({ c: 1, a: 2, b: 3, d: 4 });
    expect(["a", "b", "c", "d"].map((id) => dataset.versionOf(id))).toEqual([2, 2, 2, 2]);
  });

  it("puts the row last with no row to go before, and leaves a row whose place stays on its version", () => {
    const dataset = steps();

    expect(dataset.move("a", null, null)).toEqual({ kind: "applied", version: 2 });
    expect(order(dataset)).toEqual({ b: 1, c: 2, d: 3, a: 4 });
    expect(dataset.move("a", null, null)).toEqual({ kind: "applied", version: 2 });
  });

  it("keeps rows that share a place in their stored order", () => {
    const dataset = new ShowcaseDataset({
      id: "ties",
      rowId: "id",
      orderField: "place",
      fields: [field("id", "text"), field("place", "number")],
      rows: [
        { id: "y", place: 1 },
        { id: "x", place: 1 },
        { id: "z", place: 0 },
      ],
    });

    dataset.move("z", null, null);

    expect(dataset.rows().map((row) => [row["id"], row["place"]])).toEqual([
      ["y", 1],
      ["x", 2],
      ["z", 3],
    ]);
  });

  it("refuses a row it does not hold, a version the row left, a place it cannot take, and a dataset with no order", () => {
    const dataset = steps();
    dataset.move("a", "c", null);

    expect(dataset.move("x", null, null)).toEqual({ kind: "missing" });
    expect(dataset.move("a", null, 1)).toEqual({ kind: "conflict", version: 2 });
    expect(dataset.move("a", "a", null)).toEqual({ kind: "rejected", issue: "A row cannot go before itself" });
    expect(dataset.move("a", "x", null)).toEqual({ kind: "rejected", issue: "No row has this id" });
    expect(invoices().move("INV-1", null, null)).toEqual({ kind: "unordered" });
    expect(invoices().orderField).toBeNull();
  });

  it("keeps the order field when seen through a rule", () => {
    expect(steps().seenAs((row) => row).orderField).toBe("place");
  });

  it("takes a number field other than the id as the order field, and refuses any other", () => {
    expect(new ShowcaseDataset(ordered("place")).orderField).toBe("place");
    expect(() => new ShowcaseDataset(ordered("id"))).toThrow(DatasetDefinitionError);
    expect(() => new ShowcaseDataset(ordered("name"))).toThrow("The order field name is not a number field of steps");
    expect(() => new ShowcaseDataset(ordered("missing"))).toThrow(DatasetDefinitionError);
  });
});

describe("placing an added row or a copy", () => {
  /** The ids of the rows in their stored order. */
  const idsOf = (dataset: ShowcaseDataset): readonly string[] => dataset.rows().map((row) => String(row["id"]));
  const values = new Map<string, DatasetNewValue>([["title", "New"]]);

  it("adds last when no place is asked, first for none, and right after a row, each row reachable where it went", () => {
    const dataset = tasks([
      { id: "T-001", title: "A", tags: [], note: null },
      { id: "T-002", title: "B", tags: [], note: null },
    ]);

    expect(dataset.add(values, null)).toEqual({ kind: "applied", rowId: "T-003", version: 1 });
    expect(dataset.add(values, "T-001")).toEqual({ kind: "applied", rowId: "T-004", version: 1 });
    expect(dataset.add(values)).toEqual({ kind: "applied", rowId: "T-005", version: 1 });
    expect(idsOf(dataset)).toEqual(["T-003", "T-001", "T-004", "T-002", "T-005"]);
    expect(dataset.change("T-002", new Map([["note", "moved"]]), 1)).toEqual({ kind: "applied", version: 2 });
    expect(dataset.rows().at(3)?.["note"]).toBe("moved");
  });

  it("copies a row right after its original, and refuses a place that names no row, adding nothing", () => {
    const dataset = invoices();

    expect(dataset.copy("INV-1", new Map(), "INV-1")).toEqual({ kind: "applied", rowId: "INV-3", version: 1 });
    expect(idsOf(dataset)).toEqual(["INV-1", "INV-3", "INV-2"]);
    const refused = { kind: "misplaced", issue: "No row has this id" };
    expect(dataset.copy("INV-1", new Map(), "INV-9")).toEqual(refused);
    expect(tasks().add(values, "T-404")).toEqual(refused);
    expect(idsOf(dataset)).toEqual(["INV-1", "INV-3", "INV-2"]);
  });

  it("places a row in the manual order of a dataset that keeps one, every place numbered again", () => {
    const dataset = steps();

    const copied = dataset.copy("a", new Map([["name", "First again"]]), "a");
    expect(copied).toEqual({ kind: "applied", rowId: "added-1", version: 1 });
    expect(order(dataset)).toEqual({ a: 1, "added-1": 2, b: 3, c: 4, d: 5 });
    expect(dataset.add(new Map([["name", "Zeroth"]]), null)).toEqual({ kind: "applied", rowId: "added-2", version: 1 });
    expect(order(dataset)).toEqual({ "added-2": 1, a: 2, "added-1": 3, b: 4, c: 5, d: 6 });
    expect(dataset.versionOf("a")).toBe(2);
    expect(dataset.add(new Map([["name", "Last"]]))).toEqual({ kind: "applied", rowId: "added-3", version: 1 });
    expect(Object.entries(order(dataset)).at(-1)).toEqual(["added-3", 7]);
    expect(
      dataset.add(
        new Map<string, DatasetNewValue>([
          ["name", "Placed"],
          ["place", 1],
        ]),
      ),
    ).toEqual({
      kind: "rejected",
      issues: new Map([["place", "The API gives a new row its place: say where it goes instead"]]),
    });
  });
});
