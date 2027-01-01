// Sample people shared by the data-grid examples: the web showcase's rows, so both show the same records. The rows
// are the API's (`mobile-people`, #51); here is how one is read and how its values look.
// Sample data only: avatars come from Unsplash (as the kanban examples' do), and countries render as emoji flags.

import { CurrencyFormatSpecSchema, formatCurrencyValue, formatResultText } from "@repo/ui-kit-logic";
import { z } from "zod";

const AvailabilitySchema = z.enum(["online", "away", "busy", "offline"]);
export type DataGridSampleAvailability = z.output<typeof AvailabilitySchema>;

const StatusSchema = z.enum(["active", "inactive"]);
export type DataGridSampleStatus = z.output<typeof StatusSchema>;

const CountrySchema = z.enum(["us", "gb", "ca", "au", "de", "my", "es", "jp", "fr", "it", "br", "in"]);
export type DataGridSampleCountry = z.output<typeof CountrySchema>;

/** A person as the API sends one (`mobile-people`). A module constant: the read port is made once per schema. */
export const DATA_GRID_SAMPLE_PERSON_ROWS = z.object({
  id: z.string(),
  name: z.string(),
  availability: AvailabilitySchema,
  avatar: z.string(),
  status: StatusSchema,
  flag: CountrySchema,
  email: z.string(),
  company: z.string(),
  role: z.string(),
  joined: z.string(),
  location: z.string(),
  balance: z.number(),
  details: z.string(),
});
export type DataGridSamplePerson = z.output<typeof DATA_GRID_SAMPLE_PERSON_ROWS>;

/** The people live in the API: it sorts, filters, searches and pages them (#51). */
export const DATA_GRID_SAMPLE_PEOPLE_DATASET = "mobile-people";

/** Emoji flag per sample country (regional-indicator pairs). */
export const DATA_GRID_SAMPLE_FLAGS: Readonly<Record<DataGridSampleCountry, string>> = {
  us: "🇺🇸",
  gb: "🇬🇧",
  ca: "🇨🇦",
  au: "🇦🇺",
  de: "🇩🇪",
  my: "🇲🇾",
  es: "🇪🇸",
  jp: "🇯🇵",
  fr: "🇫🇷",
  it: "🇮🇹",
  br: "🇧🇷",
  in: "🇮🇳",
};

/** Presence dot colour per availability, from the kit's tone tokens. */
export const DATA_GRID_SAMPLE_AVAILABILITY_CLASS_NAMES: Readonly<Record<DataGridSampleAvailability, string>> = {
  online: "bg-tone-green",
  away: "bg-tone-yellow",
  busy: "bg-destructive",
  offline: "bg-muted-foreground",
};

/** Rows per page every basic example starts with. */
export const DATA_GRID_SAMPLE_PAGE_SIZE = 5;

/** US dollars with the currency's symbol, the shared money format's default. */
const BALANCE_FORMAT = CurrencyFormatSpecSchema.parse({});

/** A balance as US dollars, e.g. `$5,143.03`: whole cents through the data grid's shared money formatter. */
export function formatDataGridSampleBalance(balance: number): string {
  return formatResultText(formatCurrencyValue(Math.round(balance * 100), "USD", BALANCE_FORMAT, "en-US"), "");
}

/** The avatar fallback: the first letter of every word of the name. */
export function getDataGridSampleInitials(name: string): string {
  return name
    .split(" ")
    .map((word: string): string => word.charAt(0))
    .join("");
}

/** Stable row id for `useTable({ getRowId })`. */
export function getDataGridSamplePersonId(person: DataGridSamplePerson): string {
  return person.id;
}
