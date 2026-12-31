import { describe, expect, it } from "vite-plus/test";

import type { FileSource, ImportProgress } from "../../ports/import-ports";
import { IMPORT_CANCELLED, memoryFileSource, readSourceBytes, SOURCE_CHUNK_BYTES, tooLarge } from "../source-bytes";

/** Collects every chunk of a source. */
async function collect(source: FileSource, chunkSize: number, signal?: AbortSignal): Promise<number[]> {
  const sizes: number[] = [];
  for await (const chunk of source.chunks(chunkSize, signal)) {
    sizes.push(chunk.byteLength);
  }
  return sizes;
}

/** A source that claims one size and holds more bytes. */
function lyingSource(claimed: number, actual: number): FileSource {
  const real = memoryFileSource(new Uint8Array(actual), "x.json", "application/json");
  return { ...real, size: claimed };
}

describe("memoryFileSource", () => {
  it("reads ranges and chunks, and stops chunking when cancelled", async () => {
    const source = memoryFileSource(Uint8Array.from([1, 2, 3, 4, 5]), "a.csv", "text/csv");
    expect(source.size).toBe(5);
    expect([...(await source.read(1, 3))]).toEqual([2, 3]);
    expect(await collect(source, 2)).toEqual([2, 2, 1]);
    expect(await collect(source, 2, AbortSignal.abort())).toEqual([]);
  });
});

describe("readSourceBytes", () => {
  it("reads every chunk and reports progress", async () => {
    const progress: ImportProgress[] = [];
    const bytes = new Uint8Array(SOURCE_CHUNK_BYTES + 3).fill(7);
    const read = await readSourceBytes(memoryFileSource(bytes, "a", ""), bytes.byteLength, {
      onProgress: (step: ImportProgress) => progress.push(step),
    });
    expect(read.ok && read.bytes.byteLength).toBe(bytes.byteLength);
    expect(read.ok && read.bytes.at(-1)).toBe(7);
    expect(progress.map((step) => step.done)).toEqual([SOURCE_CHUNK_BYTES, SOURCE_CHUNK_BYTES + 3]);
  });

  it("refuses a file that claims to be too large before reading it", async () => {
    expect(await readSourceBytes(lyingSource(11, 1), 10)).toEqual({ ok: false, error: tooLarge(10) });
  });

  it("stops a file whose size lied as soon as it passes the limit", async () => {
    expect(await readSourceBytes(lyingSource(1, 11), 10)).toEqual({ ok: false, error: tooLarge(10) });
  });

  it("reports a cancel", async () => {
    expect(await readSourceBytes(memoryFileSource(new Uint8Array(4), "a", ""), 10, { signal: AbortSignal.abort() })).toEqual({
      ok: false,
      error: IMPORT_CANCELLED,
    });
  });
});
