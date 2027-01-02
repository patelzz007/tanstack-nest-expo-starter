import { bookVisits, isVisitPlan, releaseVisits, visitField, withVisitFigures } from "./service-visit-plan.js";
import type { DatasetField, DatasetRow } from "./showcase-dataset.js";

/** A field of a test dataset. */
function field(name: string): DatasetField {
  return {
    name,
    kind: "text",
    nullable: false,
    sortable: true,
    searchable: false,
    facetable: false,
    editable: false,
    options: null,
    groupable: false,
    measure: null,
  };
}

const SITE: DatasetRow = {
  id: "SITE-001",
  visitsDue: 4,
  "visit-2026-12-12": "completed",
  "visit-2026-12-20": "missed",
  "visit-2026-12-28": "booked",
  "visit-2026-12-29": "unbooked",
  "visit-2026-12-30": "unbooked",
  coverage: 50,
  unbooked: 2,
  missed: 1,
};

describe("a visit plan", () => {
  it("is a dataset with the figures' fields and at least one day", () => {
    const figures = ["id", "visitsDue", "coverage", "unbooked", "missed"].map(field);

    expect(isVisitPlan([...figures, field(visitField("2026-12-21"))])).toBe(true);
    expect(isVisitPlan(figures)).toBe(false);
    expect(isVisitPlan([field("id"), field(visitField("2026-12-21"))])).toBe(false);
  });

  it("works a site's coverage out as the visits done or booked over those due, and counts those to book and missed", () => {
    expect(withVisitFigures(SITE)).toEqual(SITE);
    expect(withVisitFigures({ ...SITE, visitsDue: 3 })).toMatchObject({ coverage: 66.7 });
    expect(withVisitFigures({ ...SITE, visitsDue: 0 })).toMatchObject({ coverage: 0 });
    expect(withVisitFigures({ ...SITE, visitsDue: null })).toMatchObject({ coverage: 0 });
  });

  it("books every visit still to book, and names the days it booked", () => {
    const booking = bookVisits(SITE);

    expect(booking.days).toEqual(["2026-12-29", "2026-12-30"]);
    expect(booking.row).toMatchObject({ "visit-2026-12-29": "booked", "visit-2026-12-30": "booked", coverage: 100, unbooked: 0 });
    expect(bookVisits(booking.row).days).toEqual([]);
  });

  it("puts named visits back to book only while they are booked", () => {
    const { row } = bookVisits(SITE);
    const release = releaseVisits(row, ["2026-12-29", "2026-12-12", "2027-01-01"]);

    expect(release.days).toEqual(["2026-12-29"]);
    expect(release.row).toMatchObject({
      "visit-2026-12-29": "unbooked",
      "visit-2026-12-12": "completed",
      coverage: 75,
      unbooked: 1,
    });
  });
});
