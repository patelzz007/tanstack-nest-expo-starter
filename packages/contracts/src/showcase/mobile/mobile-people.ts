// The rows of the phone's sample people (`mobile-people`, #51): the web showcase's people, so both show the same records.

import { z } from "zod";

/** Whether a person is around: the dot on their avatar. */
export const MobilePersonAvailabilitySchema = z.enum(["online", "away", "busy", "offline"]);
export type MobilePersonAvailability = z.output<typeof MobilePersonAvailabilitySchema>;

/** Whether a person's account is in use. */
export const MobilePersonStatusSchema = z.enum(["active", "inactive"]);
export type MobilePersonStatus = z.output<typeof MobilePersonStatusSchema>;

/** The two-letter code of a person's country, for its flag. */
export const MobileCountrySchema = z.enum(["us", "gb", "ca", "au", "de", "my", "es", "jp", "fr", "it", "br", "in"]);
export type MobileCountry = z.output<typeof MobileCountrySchema>;

/** A person as the API sends one (`mobile-people` and its copies). Its place in the manual order is left out. */
export const MobilePersonRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  availability: MobilePersonAvailabilitySchema,
  avatar: z.string(),
  status: MobilePersonStatusSchema,
  flag: MobileCountrySchema,
  email: z.string(),
  company: z.string(),
  role: z.string(),
  joined: z.string(),
  location: z.string(),
  balance: z.number(),
  details: z.string(),
});
export type MobilePersonRow = z.output<typeof MobilePersonRowSchema>;
