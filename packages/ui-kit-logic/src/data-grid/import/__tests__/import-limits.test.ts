// Spec §13.5 "No huge synchronous import operations" and §10's bounded sizes: an import refuses a file over its byte
// limit before reading it, stops reading a file that grows past the limit while it is read (a source may lie about its
// size), and refuses a file with more rows than its limit, having read no more of it than it needed.

import { describe, expect, it } from "vite-plus/test";

import type { FileSource } from "../../ports/import-ports";
import { parseImportFile } from "../import-pipeline";
import { ImportLimitsSchema } from "../parsed-table";
import { readSourceBytes, SOURCE_CHUNK_BYTES } from "../source-bytes";
import { textImportParser } from "../text-import";

const MIB = 1024 * 1024;
const RECORD = new TextEncoder().encode("name,amount\n");
/** 1 MiB of CSV records after a header: `aaaaaaaa,1\n` repeated. */
const BODY = new TextEncoder().encode("aaaaaaaa,1\n".repeat(Math.floor(MIB / 11)));

/** What a source was asked for. */
interface Reads {
  read: number;
  chunks: number;
}

/**
 * A source that claims `claimedSize` bytes and yields a header and then 1 MiB chunks of records without end, as a
 * hostile or broken one could. `reads` counts what was asked of it.
 */
function endlessSource(claimedSize: number, reads: Reads): FileSource {
  return {
    name: "endless.csv",
    size: claimedSize,
    mediaType: "text/csv",
    read: (start: number, end: number): Promise<Uint8Array> => {
      reads.read += 1;
      return Promise.resolve(RECORD.slice(start, end));
    },
    chunks: async function* chunks(): AsyncGenerator<Uint8Array> {
      yield RECORD;
      for (;;) {
        reads.chunks += 1;
        yield BODY;
      }
    },
  };
}

describe("import limits (spec §13.5)", () => {
  it("refuses a file that says it is over the byte limit, without reading a byte of it", async () => {
    const reads: Reads = { read: 0, chunks: 0 };
    const result = await parseImportFile(endlessSource(200 * MIB, reads), {
      parsers: [textImportParser()],
      limits: { maxBytes: 100 * MIB },
    });

    expect(result).toMatchObject({ ok: false, error: { code: "too-large" } });
    expect(reads).toEqual({ read: 0, chunks: 0 });
  });

  it("stops reading a source that grows past the byte limit while it is read", async () => {
    const reads: Reads = { read: 0, chunks: 0 };
    const result = await readSourceBytes(endlessSource(10, reads), 4 * MIB);

    expect(result).toMatchObject({ ok: false, error: { code: "too-large" } });
    // The limit's worth of chunks and the one that passed it; never the rest of an endless file.
    expect(reads.chunks).toBeLessThanOrEqual(Math.ceil((4 * MIB) / SOURCE_CHUNK_BYTES) + 1);
  });

  it("stops parsing a text file that passes the byte limit, whatever size it claimed", async () => {
    const reads: Reads = { read: 0, chunks: 0 };
    const result = await parseImportFile(endlessSource(10, reads), {
      parsers: [textImportParser()],
      limits: { maxBytes: 4 * MIB },
    });

    expect(result).toMatchObject({ ok: false, error: { code: "too-large" } });
    expect(reads.chunks).toBeLessThanOrEqual(5);
  });

  it("refuses a file with more rows than the limit, having read only as far as the limit", async () => {
    const reads: Reads = { read: 0, chunks: 0 };
    const limits = ImportLimitsSchema.parse({ maxRows: 1000 });
    const result = await parseImportFile(endlessSource(10, reads), { parsers: [textImportParser()], limits });

    expect(result).toMatchObject({ ok: false, error: { code: "too-many-rows" } });
    expect(reads.chunks).toBe(1);
  });
});
