import { z } from "zod";

const ApiUrlSchema = z.url({ protocol: /^https?$/ }).default("http://localhost:4000");

/** The API's own address. For the server only: a browser goes through `/api` and must not learn it. */
export function apiUrl(): string {
  return ApiUrlSchema.parse(process.env["API_URL"]);
}
