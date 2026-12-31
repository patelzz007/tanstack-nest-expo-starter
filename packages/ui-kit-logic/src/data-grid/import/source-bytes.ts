// Reading a file source: a platform-free `FileSource` over bytes (for tests, a Web Worker and the phone), and reading
// a whole source within the byte limit, chunk by chunk, so a file whose size lied is still stopped at the limit and a
// cancel stops the read between chunks.

import type { TransferError } from "../export/build-document";
import type { FileSource, ImportProgress } from "../ports/import-ports";

/** The chunk size sources are read in: 1 MiB. */
export const SOURCE_CHUNK_BYTES = 1024 * 1024;

/**
 * A file source over bytes already in memory.
 *
 * **How to use:** `memoryFileSource(new TextEncoder().encode(json), "rows.json", "application/json")`.
 * **Design:** adapter of the `FileSource` port with no platform API.
 */
export function memoryFileSource(bytes: Uint8Array, name: string, mediaType: string): FileSource {
  return {
    name,
    size: bytes.byteLength,
    mediaType,
    read: (start: number, end: number): Promise<Uint8Array> => Promise.resolve(bytes.slice(start, end)),
    chunks: async function* chunks(chunkSize: number, signal?: AbortSignal): AsyncGenerator<Uint8Array> {
      for (let offset = 0; offset < bytes.byteLength; offset += chunkSize) {
        if (signal?.aborted === true) {
          return;
        }
        yield bytes.slice(offset, offset + chunkSize);
      }
    },
  };
}

/** What reading a whole source gave: its bytes, or why it stopped. */
export type SourceBytes =
  | { readonly ok: true; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly error: TransferError };

/** The error of a file over the byte limit. */
export function tooLarge(maxBytes: number): TransferError {
  return { code: "too-large", message: `The file is larger than ${String(maxBytes)} bytes, the most one import takes.` };
}

/** The error of a cancelled import. */
export const IMPORT_CANCELLED: TransferError = { code: "cancelled", message: "The import was cancelled." };

/**
 * Every byte of `source`, read in chunks: refused before reading when it claims to be over `maxBytes`, and stopped
 * as soon as what was read passes it. Progress is reported per chunk.
 */
export async function readSourceBytes(
  source: FileSource,
  maxBytes: number,
  options: { readonly signal?: AbortSignal; readonly onProgress?: (progress: ImportProgress) => void } = {},
): Promise<SourceBytes> {
  if (source.size > maxBytes) {
    return { ok: false, error: tooLarge(maxBytes) };
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  for await (const chunk of source.chunks(SOURCE_CHUNK_BYTES, options.signal)) {
    total += chunk.byteLength;
    if (total > maxBytes) {
      return { ok: false, error: tooLarge(maxBytes) };
    }
    chunks.push(chunk);
    options.onProgress?.({ phase: "reading", done: total, total: source.size });
  }
  if (options.signal?.aborted === true) {
    return { ok: false, error: IMPORT_CANCELLED };
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, bytes };
}
