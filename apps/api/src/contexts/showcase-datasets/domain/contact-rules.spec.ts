import { contactGuard, isContactSet } from "./contact-rules.js";
import type { DatasetField } from "./showcase-dataset.js";

/** A field of a kind, as a dataset file names it. */
function field(name: string, kind: DatasetField["kind"]): DatasetField {
  return {
    name,
    kind,
    nullable: true,
    sortable: true,
    searchable: false,
    facetable: false,
    editable: true,
    options: null,
    groupable: false,
    measure: null,
  };
}

describe("a contact's rule", () => {
  it("holds for a dataset with a text field named email only", () => {
    expect(isContactSet([field("name", "text"), field("email", "text")])).toBe(true);
    expect(isContactSet([field("email", "multi")])).toBe(false);
    expect(isContactSet([field("mail", "text")])).toBe(false);
  });

  it("refuses an email that is not empty and not an address", () => {
    expect(contactGuard({ email: "ada@example.com" })).toEqual(new Map());
    expect(contactGuard({ email: null })).toEqual(new Map());
    expect(contactGuard({})).toEqual(new Map());
    for (const email of ["not-an-email", "a@b", "a b@example.com", 7]) {
      expect(contactGuard({ email })).toEqual(new Map([["email", "This field takes an email address"]]));
    }
  });
});
