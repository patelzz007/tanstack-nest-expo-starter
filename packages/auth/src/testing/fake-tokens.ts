import { EmailSchema, EpochMsSchema, NameSchema, PasskeySchema, SessionSchema } from "@repo/contracts";
import { z } from "zod";

// The fake keeps no state on a server, so everything it hands out carries its own data: a token in a link, a two-factor
// challenge, and the session record in the store. Each is `fake.` and base64url JSON. Nothing is signed, because nothing
// here is secret: the fake grants no access to anything, and a record someone edits by hand only changes their own test.

const PREFIX = "fake.";

/** What a link or a challenge is for. A token for one purpose is refused for another. */
export const FakeTokenPurposeSchema = z.enum(["twoFactor", "verifyEmail", "resetPassword", "magicLink"]);
export type FakeTokenPurpose = z.infer<typeof FakeTokenPurposeSchema>;

const FakeTokenSchema = z.object({
  purpose: FakeTokenPurposeSchema,
  email: EmailSchema,
  /** The name given when registering, so the verified account keeps it. */
  name: NameSchema.optional(),
  expiresAt: EpochMsSchema,
});
export type FakeToken = z.infer<typeof FakeTokenSchema>;

/** Passkeys kept per test account. A cookie holds about 4 KB, and a real person rarely has more. */
export const MAX_FAKE_PASSKEYS = 10;

/**
 * What the fake keeps in the session store: the session, and the account data a stateless fake cannot keep anywhere
 * else. A server render reads it from the cookie, so the account pages show the same on the server and in the browser.
 */
export const FakeSessionRecordSchema = z.object({
  session: SessionSchema,
  passkeys: z.array(PasskeySchema).max(MAX_FAKE_PASSKEYS),
});
export type FakeSessionRecord = z.infer<typeof FakeSessionRecordSchema>;

/** Everything the fake writes as a `fake.` string. */
type FakeValue = FakeToken | FakeSessionRecord;

/** Anything but printable ASCII. `JSON.stringify` has already escaped the control characters below the space. */
const NOT_PRINTABLE_ASCII = /[^ -~]/gu;
const HEX = 16;
const ESCAPE_DIGITS = 4;

/**
 * Writes a character as JSON `\uXXXX` escapes, which `JSON.parse` reads back as the same character: one escape per
 * UTF-16 unit, so a character beyond the first plane, such as an emoji, becomes its surrogate pair.
 */
function escapeCharacter(character: string): string {
  let escaped = "";
  for (let unit = 0; unit < character.length; unit += 1) {
    escaped += `\\u${character.charCodeAt(unit).toString(HEX).padStart(ESCAPE_DIGITS, "0")}`;
  }
  return escaped;
}

/**
 * JSON as base64url. Non-ASCII characters are escaped first, because `btoa` takes Latin-1 only, and this keeps it free of
 * `TextEncoder`, which not every phone runtime has. The result is safe in a URL and in a cookie.
 */
function toBase64Url(value: FakeValue): string {
  const ascii = JSON.stringify(value).replaceAll(NOT_PRINTABLE_ASCII, escapeCharacter);
  return btoa(ascii).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

/** Reads base64url JSON through a schema, or gives `undefined` for anything that is not exactly what it should be. */
function fromBase64Url<TSchema extends z.ZodType>(text: string, schema: TSchema): z.output<TSchema> | undefined {
  try {
    const result = schema.safeParse(JSON.parse(atob(text.replaceAll("-", "+").replaceAll("_", "/"))));
    return result.success ? result.data : undefined;
  } catch {
    // `atob` and `JSON.parse` throw on text that is not base64 or not JSON: an invalid value, like any other.
    return undefined;
  }
}

/** Writes a token or a session record as a `fake.` string. */
export function encodeFakeValue(value: FakeValue): string {
  return `${PREFIX}${toBase64Url(value)}`;
}

/** Reads a `fake.` string through a schema. Anything else, a tampered value included, gives `undefined`. */
export function decodeFakeValue<TSchema extends z.ZodType>(text: string, schema: TSchema): z.output<TSchema> | undefined {
  return text.startsWith(PREFIX) ? fromBase64Url(text.slice(PREFIX.length), schema) : undefined;
}

/**
 * Reads a token for one purpose. It gives `undefined`, which the gateway answers as `expired`, for a token that has
 * expired, is meant for something else, or is not a token at all, as the API will not say which either.
 */
export function decodeFakeToken(text: string, purpose: FakeTokenPurpose, now: number): FakeToken | undefined {
  const token = decodeFakeValue(text, FakeTokenSchema);
  return token?.purpose === purpose && token.expiresAt > now ? token : undefined;
}
