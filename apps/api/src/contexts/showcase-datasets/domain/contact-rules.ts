// A contact's rule (#51, D21): a dataset's text field named `email` holds an email address, so an added row, an
// import's line or an edit that gives it anything else is refused by the API, whatever the browser checked.

import { type DatasetField, type DatasetRow, type DatasetWriteGuard, isDatasetText } from "./showcase-dataset.js";

/** An address: something, an at sign, a domain with a dot, and no spaces. */
const EMAIL_ADDRESS = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

/** Whether a dataset's fields make contacts: a text field named `email`. */
export function isContactSet(fields: readonly DatasetField[]): boolean {
  return fields.some((field: DatasetField): boolean => field.name === "email" && field.kind === "text");
}

/** A contact breaks the rule on an email that is not empty and is not an address. */
export const contactGuard: DatasetWriteGuard = (row: DatasetRow): ReadonlyMap<string, string> => {
  const email = row["email"] ?? null;
  return email === null || (isDatasetText(email) && EMAIL_ADDRESS.test(email))
    ? new Map()
    : new Map([["email", "This field takes an email address"]]);
};
