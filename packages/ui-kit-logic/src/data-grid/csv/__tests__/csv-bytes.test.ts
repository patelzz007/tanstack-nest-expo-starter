import { describe, expect, it } from "vite-plus/test";

import { endsWithHighSurrogate, utf8ByteLength, utf8Prefix } from "../csv-bytes";

describe("UTF-8 sizes", () => {
  it.each([
    ["", 0],
    ["abc", 3],
    ["é", 2],
    ["€", 3],
    ["😀", 4],
    ["\uD800", 3],
    ["\uDC00x", 4],
    ["a\uD800b", 5],
  ])("of %j is %i bytes, as an encoder writes it", (text, bytes) => {
    expect(utf8ByteLength(text)).toBe(bytes);
    expect(utf8ByteLength(text)).toBe(Buffer.byteLength(text, "utf8"));
  });

  it("tells a text that ends on the first half of a surrogate pair", () => {
    expect(endsWithHighSurrogate("a\uD83D")).toBe(true);
    expect(endsWithHighSurrogate("😀")).toBe(false);
    expect(endsWithHighSurrogate("")).toBe(false);
  });

  it("cuts text at a byte budget without splitting a character", () => {
    expect(utf8Prefix("abc", 2)).toBe("ab");
    expect(utf8Prefix("a€b", 3)).toBe("a");
    expect(utf8Prefix("a€b", 4)).toBe("a€");
    expect(utf8Prefix("😀x", 3)).toBe("");
    expect(utf8Prefix("😀x", 5)).toBe("😀x");
    expect(utf8Prefix("abc", 0)).toBe("");
  });
});
