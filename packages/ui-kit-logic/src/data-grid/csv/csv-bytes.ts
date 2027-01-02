// UTF-8 sizes of text, for the byte limit. Counted by hand, because `TextEncoder` is a platform global the shared
// logic does not rely on. A lone surrogate counts as the three bytes of the U+FFFD that replaces it on encoding. The
// parser holds back a high surrogate that ends a chunk, so a pair split across chunks is counted once, as four bytes.

/** The largest code unit that UTF-8 writes in one byte. */
const ONE_BYTE_MAX = 0x7f;

/** The largest code unit that UTF-8 writes in two bytes. */
const TWO_BYTE_MAX = 0x7ff;

/** The range of a UTF-16 high surrogate. */
const HIGH_SURROGATE = { min: 0xd800, max: 0xdbff };

/** The range of a UTF-16 low surrogate. */
const LOW_SURROGATE = { min: 0xdc00, max: 0xdfff };

/** Bytes of a character outside the Basic Multilingual Plane (a surrogate pair). */
const SURROGATE_PAIR_BYTES = 4;

/** Bytes of any other character in the Basic Multilingual Plane. */
const THREE_BYTES = 3;

/** Whether a code unit is in a range. */
function isWithin(code: number, range: { readonly min: number; readonly max: number }): boolean {
  return code >= range.min && code <= range.max;
}

/** Whether a text ends on a high surrogate, the first half of a pair the next chunk may finish. */
export function endsWithHighSurrogate(text: string): boolean {
  return isWithin(text.charCodeAt(text.length - 1), HIGH_SURROGATE);
}

/** The UTF-8 size of the character at `index`, and how many UTF-16 units it takes. */
function characterAt(text: string, index: number): { readonly bytes: number; readonly units: number } {
  const code = text.charCodeAt(index);
  if (code <= ONE_BYTE_MAX) return { bytes: 1, units: 1 };
  if (code <= TWO_BYTE_MAX) return { bytes: 2, units: 1 };
  const isPair = isWithin(code, HIGH_SURROGATE) && isWithin(text.charCodeAt(index + 1), LOW_SURROGATE);
  return isPair ? { bytes: SURROGATE_PAIR_BYTES, units: 2 } : { bytes: THREE_BYTES, units: 1 };
}

/** The number of bytes `text` takes in UTF-8. */
export function utf8ByteLength(text: string): number {
  let bytes = 0;
  for (let index = 0; index < text.length;) {
    const character = characterAt(text, index);
    bytes += character.bytes;
    index += character.units;
  }
  return bytes;
}

/** The longest start of `text` that fits in `maxBytes` of UTF-8, never splitting a character. */
export function utf8Prefix(text: string, maxBytes: number): string {
  let bytes = 0;
  let index = 0;
  while (index < text.length) {
    const character = characterAt(text, index);
    if (bytes + character.bytes > maxBytes) break;
    bytes += character.bytes;
    index += character.units;
  }
  return text.slice(0, index);
}
