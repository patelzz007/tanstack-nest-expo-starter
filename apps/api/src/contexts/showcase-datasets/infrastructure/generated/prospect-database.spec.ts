import { GENERATED_DATASETS, type GeneratedRow } from "./generated-datasets.js";
import {
  PROSPECT_DATABASE_DEFAULT_SIZE,
  PROSPECT_DATABASE_ID,
  PROSPECT_LISTS,
  PROSPECT_REPS,
  type ProspectRow,
  prospectRowAt,
} from "./prospect-database.js";
import { rowStream, seedOf } from "./sample-random.js";
import { SAMPLE_AS_OF_MS, SAMPLE_WINDOW_START_MS } from "./sample-time.js";

/** The prospect at `index`, as the dataset makes it. */
function prospectAt(index: number): ProspectRow {
  return prospectRowAt(rowStream(PROSPECT_DATABASE_ID, index), index);
}

/** The prospects from `start` (included) to `end` (excluded). */
function prospects(start: number, end: number): ProspectRow[] {
  return Array.from({ length: end - start }, (_, offset): ProspectRow => prospectAt(start + offset));
}

/** The prospects the admin's checks read: both ends and the middle of the default 50,000. */
const CHECKED: readonly ProspectRow[] = [
  ...prospects(0, 250),
  ...prospects(PROSPECT_DATABASE_DEFAULT_SIZE / 2, PROSPECT_DATABASE_DEFAULT_SIZE / 2 + 250),
  ...prospects(PROSPECT_DATABASE_DEFAULT_SIZE - 250, PROSPECT_DATABASE_DEFAULT_SIZE),
];

/** The dataset's generator. */
function generate(size: number): GeneratedRow[] {
  const generator = GENERATED_DATASETS.get(PROSPECT_DATABASE_ID);
  if (generator === undefined) {
    throw new Error("The prospect database has no generator.");
  }
  return generator(size);
}

describe("scenario 23, Prospect Database", () => {
  it("makes the admin showcase's first 100 prospects, byte for byte (its pinned fingerprint)", () => {
    const fingerprint = seedOf(JSON.stringify({ rows: generate(100), workbook: null }))
      .toString(16)
      .padStart(8, "0");
    expect(fingerprint).toBe("29494989");
  });

  it("makes the admin showcase's first and last prospects", () => {
    expect(prospectAt(0)).toEqual({
      id: "PRS-000001",
      company: "Orthavi Logistics Pte Ltd",
      contact: "Zevratis Lorvuvra",
      contactInitials: "ZL",
      email: "zevratis.lorvuvra1@example.com",
      title: "Head of Finance",
      industry: "Retail",
      state: "Selangor",
      employees: 3147,
      intentScore: 10,
      intentTopic: "E-invoicing",
      stage: "contacted",
      owner: "Fenwyrin Zelvoro",
      lists: ["Dormant", "Q1 outreach"],
      lastActivityAt: 1_791_737_940_000,
      estimatedValue: 1_291_900,
    });
    expect(JSON.stringify(prospectAt(99_999))).toBe(
      '{"id":"PRS-100000","company":"Kestora Supplies Holdings","contact":"Wynralix Odavathi","contactInitials":"WO","email":"wynralix.odavathi100000@example.com","title":"Founder","industry":"Healthcare","state":"Kedah","employees":2551,"intentScore":60,"intentTopic":"Payroll","stage":"contacted","owner":"Orvybek Yarrosk","lists":[],"lastActivityAt":1782821700000,"estimatedValue":19447600}',
    );
  });

  it("owns prospects by the admin's fixed team of twelve reps", () => {
    expect(PROSPECT_REPS.map((rep): string => rep.fullName)).toEqual([
      "Rovhamon Yarraryx",
      "Rovhaquen Ravhoro",
      "Kaethlix Sunvosk",
      "Galdotis Nakhavin",
      "Fenwyrin Zelvoro",
      "Caelomon Teoqumbe",
      "Vexozar Ravhathi",
      "Lyssonor Sunvuvra",
      "Quilobek Quelosk",
      "Orvybek Yarrosk",
      "Dovrawyn Lorvoro",
      "Ilothnor Quelindo",
    ]);
  });

  it("reads any prospect on its own, the same however it is reached", () => {
    const rows = generate(300);
    for (const index of [0, 1, 299]) {
      expect(rows.at(index)).toEqual(prospectAt(index));
    }
    expect(prospectAt(49_999).id).toBe("PRS-050000");
    expect(new Set(CHECKED.map((row): string => row.id)).size).toBe(CHECKED.length);
  });

  it("keeps every prospect to known reps, known lists, example.com addresses and the sample window", () => {
    const owners = new Set(PROSPECT_REPS.map((rep): string => rep.fullName));
    for (const row of CHECKED) {
      expect(owners.has(row.owner)).toBe(true);
      expect(new Set(row.lists).size).toBe(row.lists.length);
      expect(row.lists.length).toBeLessThanOrEqual(2);
      for (const list of row.lists) {
        expect(PROSPECT_LISTS).toContain(list);
      }
      expect(row.email).toMatch(/^[a-z]+\.[a-z]+\d+@example\.com$/u);
      expect(row.contactInitials).toHaveLength(2);
      expect(row.lastActivityAt >= SAMPLE_WINDOW_START_MS && row.lastActivityAt <= SAMPLE_AS_OF_MS).toBe(true);
      expect(row.intentScore >= 0 && row.intentScore <= 100).toBe(true);
      expect(row.employees >= 5 && row.employees <= 5000).toBe(true);
      expect(row.estimatedValue % 100).toBe(0);
    }
  });
});
