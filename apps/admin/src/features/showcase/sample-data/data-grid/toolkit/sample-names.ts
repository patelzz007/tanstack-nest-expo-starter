// Made-up names for the sample data (answer 25: seeded and generated, never real people). A person's name is two
// invented syllable words; a company is an invented word, a trade and a legal form. The parts were chosen so that no
// combination is a common real name; a test enumerates every combination against a list of common names.

import type { NonEmptyList, SampleRandom } from "./sample-random";

/** The first part of a given name. */
export const GIVEN_NAME_STARTS: NonEmptyList<string> = [
  "Avel",
  "Bryth",
  "Caelo",
  "Dovra",
  "Elyth",
  "Fenwy",
  "Galdo",
  "Hesra",
  "Iloth",
  "Jorvi",
  "Kaeth",
  "Lysso",
  "Morvi",
  "Nevra",
  "Orvy",
  "Pelto",
  "Quilo",
  "Rovha",
  "Selvo",
  "Tovri",
  "Ulvra",
  "Vexo",
  "Wynra",
  "Xanthe",
  "Yorvi",
  "Zevra",
];

/** The last part of a given name. */
export const GIVEN_NAME_ENDS: NonEmptyList<string> = [
  "rin",
  "vel",
  "dax",
  "mon",
  "lix",
  "sor",
  "quen",
  "bek",
  "zar",
  "tis",
  "nor",
  "wyn",
];

/** The first part of a family name. */
export const FAMILY_NAME_STARTS: NonEmptyList<string> = [
  "Thal",
  "Vorq",
  "Kesh",
  "Brin",
  "Odav",
  "Quel",
  "Ravh",
  "Sunv",
  "Teoq",
  "Yarr",
  "Zelv",
  "Halq",
  "Ivox",
  "Lorv",
  "Nakh",
  "Pryv",
];

/** The last part of a family name. */
export const FAMILY_NAME_ENDS: NonEmptyList<string> = [
  "avin",
  "oro",
  "eth",
  "indo",
  "uvra",
  "athi",
  "iqel",
  "osk",
  "umbe",
  "aryx",
];

/** The invented word at the start of a company's name. */
export const COMPANY_WORDS: NonEmptyList<string> = [
  "Zolvar",
  "Varinth",
  "Kestora",
  "Lumarq",
  "Quazen",
  "Orthavi",
  "Pexalon",
  "Nimbrel",
  "Sovelta",
  "Virelq",
  "Ankarvo",
  "Brivane",
  "Calthor",
  "Dremavo",
  "Elsquar",
  "Furavex",
];

/** What a company does. */
export const COMPANY_TRADES: NonEmptyList<string> = [
  "Logistics",
  "Foods",
  "Retail",
  "Labs",
  "Trading",
  "Supplies",
  "Systems",
  "Textiles",
  "Freight",
  "Homeware",
  "Energy",
  "Studio",
];

/** Legal forms seen on Malaysian and regional invoices. */
export const COMPANY_FORMS: NonEmptyList<string> = ["Sdn Bhd", "Berhad", "Pte Ltd", "Enterprise", "Holdings"];

/** A made-up person: a given name and a family name. */
export interface SamplePerson {
  readonly givenName: string;
  readonly familyName: string;
  /** The two together, as a table shows them. */
  readonly fullName: string;
  /** Two letters for an avatar without a picture. */
  readonly initials: string;
}

/** A made-up given name. */
export function givenName(random: SampleRandom): string {
  return random.pick(GIVEN_NAME_STARTS) + random.pick(GIVEN_NAME_ENDS);
}

/** A made-up family name. */
export function familyName(random: SampleRandom): string {
  return random.pick(FAMILY_NAME_STARTS) + random.pick(FAMILY_NAME_ENDS);
}

/** A made-up person. */
export function samplePerson(random: SampleRandom): SamplePerson {
  const given = givenName(random);
  const family = familyName(random);
  return { givenName: given, familyName: family, fullName: `${given} ${family}`, initials: given.charAt(0) + family.charAt(0) };
}

/** A made-up company: `Kestora Logistics Sdn Bhd`. */
export function companyName(random: SampleRandom): string {
  return `${random.pick(COMPANY_WORDS)} ${random.pick(COMPANY_TRADES)} ${random.pick(COMPANY_FORMS)}`;
}

/** A made-up brand: one invented word, without a trade or form. */
export function brandName(random: SampleRandom): string {
  return random.pick(COMPANY_WORDS);
}

/** An e-mail address on the reserved `example.com` domain (RFC 2606), so it can never reach anyone. */
export function sampleEmail(person: SamplePerson, serial: number): string {
  return `${person.givenName}.${person.familyName}${String(serial)}@example.com`.toLowerCase();
}

/** The `count` made-up people of a team, every full name different (for owner, rep and agent columns). */
export function sampleTeam(random: SampleRandom, count: number): SamplePerson[] {
  const team = new Map<string, SamplePerson>();
  const limit = GIVEN_NAME_STARTS.length * GIVEN_NAME_ENDS.length * FAMILY_NAME_STARTS.length * FAMILY_NAME_ENDS.length;
  const wanted = Math.min(Math.max(0, Math.floor(count)), limit);
  while (team.size < wanted) {
    const person = samplePerson(random);
    team.set(person.fullName, person);
  }
  return [...team.values()];
}
