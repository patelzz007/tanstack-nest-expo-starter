import { auditEventAt } from "./audit-log.js";
import { inventoryRowAt } from "./inventory-manager.js";
import { prospectRowAt } from "./prospect-database.js";
import { COMPANY_WORDS, FAMILY_NAME_ENDS, FAMILY_NAME_STARTS, GIVEN_NAME_ENDS, GIVEN_NAME_STARTS } from "./sample-names.js";
import { rowStream, type SampleRandom } from "./sample-random.js";

// A small list of common real given names and family names, from Malaysia's main communities and the English-speaking
// world, in lower case. No generated name may be one of them, nor contain one as a whole word.
const COMMON_REAL_NAMES: ReadonlySet<string> = new Set([
  // Malay
  "ahmad",
  "muhammad",
  "mohamed",
  "siti",
  "nur",
  "nurul",
  "aisyah",
  "aminah",
  "fatimah",
  "farah",
  "hafiz",
  "hakim",
  "haris",
  "ismail",
  "kamal",
  "aziz",
  "rahman",
  "razak",
  "salleh",
  "yusof",
  "zainal",
  "zulkifli",
  "nadia",
  "aina",
  "amir",
  "ali",
  "abdullah",
  "ibrahim",
  // Chinese (romanised surnames and given names)
  "tan",
  "lim",
  "lee",
  "wong",
  "chan",
  "ng",
  "ong",
  "teo",
  "goh",
  "chong",
  "liew",
  "yap",
  "wei",
  "ming",
  "mei",
  "ling",
  "hui",
  // Indian
  "kumar",
  "raj",
  "ravi",
  "priya",
  "devi",
  "lakshmi",
  "suresh",
  "ramesh",
  "anand",
  "arjun",
  "kavitha",
  "muthu",
  "rajesh",
  "selvi",
  // English-speaking
  "james",
  "john",
  "robert",
  "michael",
  "william",
  "david",
  "richard",
  "thomas",
  "mary",
  "patricia",
  "jennifer",
  "linda",
  "elizabeth",
  "sarah",
  "maria",
  "anna",
  "emma",
  "olivia",
  "ava",
  "mia",
  "noah",
  "liam",
  "lucas",
  "ethan",
  "smith",
  "johnson",
  "brown",
  "jones",
  "miller",
  "davis",
  "wilson",
  "taylor",
  "marissa",
  "marek",
  "karen",
  "kevin",
  "ivan",
  "selwyn",
  "morwen",
  "tara",
  "nora",
  "vera",
]);

/** Every combination of two lists of parts. */
function combinations(starts: readonly string[], ends: readonly string[]): string[] {
  return starts.flatMap((start): string[] => ends.map((end): string => start + end));
}

/** The words of some rows, in lower case. */
function wordsOf(rows: readonly object[]): string[] {
  return [
    ...new Set(
      JSON.stringify(rows)
        .toLowerCase()
        .match(/[a-z]+/gu),
    ),
  ];
}

/** Rows `start` to `end` (excluded) of a dataset. */
function window(id: string, rowAt: (random: SampleRandom, index: number) => object, start: number, end: number): object[] {
  return Array.from({ length: end - start }, (_, offset): object => rowAt(rowStream(id, start + offset), start + offset));
}

describe("made-up names, never real people", () => {
  it("can never make a common real given name or family name: every combination is checked", () => {
    const given = combinations(GIVEN_NAME_STARTS, GIVEN_NAME_ENDS);
    const family = combinations(FAMILY_NAME_STARTS, FAMILY_NAME_ENDS);
    expect(given).toHaveLength(GIVEN_NAME_STARTS.length * GIVEN_NAME_ENDS.length);
    for (const name of [...given, ...family, ...COMPANY_WORDS]) {
      expect(COMMON_REAL_NAMES.has(name.toLowerCase()), name).toBe(false);
    }
  });

  it.each([
    { id: "inventory-manager", rowAt: inventoryRowAt, size: 10_000 },
    { id: "prospect-database", rowAt: prospectRowAt, size: 50_000 },
    { id: "audit-log", rowAt: auditEventAt, size: 100_000 },
  ])("finds no common real name in the rows of $id", ({ id, rowAt, size }) => {
    const rows = [
      ...window(id, rowAt, 0, 250),
      ...window(id, rowAt, size / 2, size / 2 + 250),
      ...window(id, rowAt, size - 250, size),
    ];
    expect(wordsOf(rows).filter((word): boolean => COMMON_REAL_NAMES.has(word))).toEqual([]);
  });
});
