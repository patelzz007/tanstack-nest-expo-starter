import {
  COMPANY_FORMS,
  COMPANY_TRADES,
  COMPANY_WORDS,
  companyName,
  FAMILY_NAME_ENDS,
  FAMILY_NAME_STARTS,
  familyName,
  GIVEN_NAME_ENDS,
  GIVEN_NAME_STARTS,
  givenName,
  sampleEmail,
  samplePerson,
  sampleTeam,
} from "./sample-names.js";
import { createSampleRandom } from "./sample-random.js";

/** Every combination of two lists of parts. */
function combinations(starts: readonly string[], ends: readonly string[]): string[] {
  return starts.flatMap((start): string[] => ends.map((end): string => start + end));
}

/** The names the stream of `seed` makes first. */
function names(seed: number): string[] {
  const random = createSampleRandom(seed);
  return [givenName(random), familyName(random), companyName(random)];
}

describe("made-up names", () => {
  it("makes people from the parts, with initials", () => {
    const person = samplePerson(createSampleRandom(1));
    expect(person.fullName).toBe(`${person.givenName} ${person.familyName}`);
    expect(person.initials).toBe(person.givenName.charAt(0) + person.familyName.charAt(0));
    expect(combinations(GIVEN_NAME_STARTS, GIVEN_NAME_ENDS)).toContain(person.givenName);
    expect(combinations(FAMILY_NAME_STARTS, FAMILY_NAME_ENDS)).toContain(person.familyName);
  });

  it("makes the same names for the same seed", () => {
    expect(names(5)).toEqual(names(5));
    expect(names(5)).not.toEqual(names(6));
  });

  it("makes companies of a word, a trade and a legal form", () => {
    const company = companyName(createSampleRandom(2));
    const [word, ...rest] = company.split(" ");
    expect(COMPANY_WORDS).toContain(word);
    expect(COMPANY_TRADES.some((trade): boolean => rest.join(" ").startsWith(trade))).toBe(true);
    expect(COMPANY_FORMS.some((form): boolean => company.endsWith(form))).toBe(true);
  });

  it("writes e-mail addresses on example.com only, in lower case", () => {
    const person = samplePerson(createSampleRandom(3));
    const email = sampleEmail(person, 7);
    expect(email).toBe(`${person.givenName}.${person.familyName}7@example.com`.toLowerCase());
    expect(email).toMatch(/^[a-z]+\.[a-z]+7@example\.com$/u);
  });

  it("makes teams of different people, and none for a count below one", () => {
    const team = sampleTeam(createSampleRandom(4), 40);
    expect(new Set(team.map((person): string => person.fullName)).size).toBe(40);
    expect(sampleTeam(createSampleRandom(4), 40)).toEqual(team);
    expect(sampleTeam(createSampleRandom(4), -2)).toEqual([]);
    expect(sampleTeam(createSampleRandom(4), 2.9)).toHaveLength(2);
  });
});
