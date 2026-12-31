import { describe, expect, it } from "vite-plus/test";

import {
  brandName,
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
} from "../sample-names";
import { createSampleRandom } from "../sample-random";
import { COMMON_REAL_NAMES } from "./common-real-names";

/** Every combination of two lists of parts. */
function combinations(starts: readonly string[], ends: readonly string[]): string[] {
  return starts.flatMap((start): string[] => ends.map((end): string => start + end));
}

describe("made-up names (answer 25: never real people)", () => {
  it("can never make a common real given name or family name: every combination is checked", () => {
    const given = combinations(GIVEN_NAME_STARTS, GIVEN_NAME_ENDS);
    const family = combinations(FAMILY_NAME_STARTS, FAMILY_NAME_ENDS);
    expect(given).toHaveLength(GIVEN_NAME_STARTS.length * GIVEN_NAME_ENDS.length);
    for (const name of [...given, ...family, ...COMPANY_WORDS]) {
      expect(COMMON_REAL_NAMES.has(name.toLowerCase()), name).toBe(false);
    }
  });

  it("makes people from the parts, with initials", () => {
    const person = samplePerson(createSampleRandom(1));
    expect(person.fullName).toBe(`${person.givenName} ${person.familyName}`);
    expect(person.initials).toBe(person.givenName.charAt(0) + person.familyName.charAt(0));
    expect(combinations(GIVEN_NAME_STARTS, GIVEN_NAME_ENDS)).toContain(person.givenName);
    expect(combinations(FAMILY_NAME_STARTS, FAMILY_NAME_ENDS)).toContain(person.familyName);
  });

  it("makes the same names for the same seed", () => {
    const names = (seed: number): string[] => {
      const random = createSampleRandom(seed);
      return [givenName(random), familyName(random), companyName(random), brandName(random)];
    };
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

  it("writes e-mail addresses on example.com only", () => {
    const person = samplePerson(createSampleRandom(3));
    expect(sampleEmail(person, 7)).toBe(`${person.givenName}.${person.familyName}7@example.com`.toLowerCase());
  });

  it("makes teams of different people, bounded by the names there are", () => {
    const team = sampleTeam(createSampleRandom(4), 40);
    expect(new Set(team.map((person): string => person.fullName)).size).toBe(40);
    expect(sampleTeam(createSampleRandom(4), -2)).toEqual([]);
    expect(sampleTeam(createSampleRandom(4), Number.MAX_SAFE_INTEGER).length).toBeLessThanOrEqual(
      GIVEN_NAME_STARTS.length * GIVEN_NAME_ENDS.length * FAMILY_NAME_STARTS.length * FAMILY_NAME_ENDS.length,
    );
  }, 60_000);
});
