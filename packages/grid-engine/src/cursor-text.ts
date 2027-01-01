// The opaque text of a position that a caller passes back to read on: JSON, as URL-safe base64.

/** Writes a position as the opaque text that callers pass back. */
export function encodeCursor<TPosition>(position: TPosition): string {
  return Buffer.from(JSON.stringify(position)).toString("base64url");
}
