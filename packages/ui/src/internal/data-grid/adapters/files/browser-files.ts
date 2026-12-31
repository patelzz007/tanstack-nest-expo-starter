// The browser adapters of the grid's file ports. `browserDownloadSink` saves a finished export as a download: a Blob,
// an object URL and a hidden link, the URL released once the browser has taken it. `browserFileSource` reads a `File`
// the person picked (or dropped) through `Blob.slice`, a range or a chunk at a time, so a large import is never held
// in one piece before the limits allow it. Neither trusts the file's name or type: the domain sniffs the bytes.

import { exportFileName, type ExportFile, type FileSink, type FileSource } from "@repo/ui-kit-logic";

/** How long a download's object URL outlives the click, so the browser can start the download. */
export const DOWNLOAD_RELEASE_DELAY_MS = 1000;

/** The extension of a file name (`report.xlsx` → `xlsx`), or empty. */
function extensionOf(name: string): string {
  return /\.(?<extension>[A-Za-z0-9]{1,8})$/.exec(name)?.groups?.["extension"] ?? "";
}

/** The file name without its extension. */
function stemOf(name: string, extension: string): string {
  return extension.length === 0 ? name : name.slice(0, -(extension.length + 1));
}

/** What the sink needs from the page: a document to hold the link, and timers. Injectable for tests. */
export interface DownloadHost {
  readonly document: Document;
  readonly createObjectUrl: (blob: Blob) => string;
  readonly revokeObjectUrl: (url: string) => void;
  readonly setTimeout: (callback: () => void, delayMs: number) => void;
}

/** The current page as a download host. */
function pageHost(): DownloadHost {
  return {
    document,
    createObjectUrl: (blob: Blob): string => URL.createObjectURL(blob),
    revokeObjectUrl: (url: string): void => {
      URL.revokeObjectURL(url);
    },
    setTimeout: (callback: () => void, delayMs: number): void => {
      window.setTimeout(callback, delayMs);
    },
  };
}

/**
 * A file sink that downloads each file in the browser. The name is made safe again here (the export command already
 * did), since the sink is a port any caller may use.
 *
 * **How to use:** `executeExport(command, { ...context, sink: browserDownloadSink() })`.
 * **Design:** adapter of the `FileSink` port.
 */
export function browserDownloadSink(host: DownloadHost = pageHost()): FileSink {
  return {
    save: (file: ExportFile): Promise<void> => {
      const extension = extensionOf(file.name);
      const blob = new Blob([new Uint8Array(file.bytes)], { type: file.mediaType });
      const url = host.createObjectUrl(blob);
      const link = host.document.createElement("a");
      link.href = url;
      link.download = exportFileName(stemOf(file.name, extension), extension.length === 0 ? "bin" : extension);
      link.hidden = true;
      host.document.body.append(link);
      link.click();
      link.remove();
      host.setTimeout((): void => {
        host.revokeObjectUrl(url);
      }, DOWNLOAD_RELEASE_DELAY_MS);
      return Promise.resolve();
    },
  };
}

/** The bytes of a blob. */
async function blobBytes(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * A file source over a browser `File` (or any `Blob` with a name). Ranges and chunks are sliced, so only what is read
 * is held in memory.
 *
 * **How to use:** `parseImportFile(browserFileSource(input.files[0]), options)`.
 * **Design:** adapter of the `FileSource` port.
 */
export function browserFileSource(file: Blob, name = file instanceof File ? file.name : "import"): FileSource {
  return {
    name,
    size: file.size,
    mediaType: file.type,
    read: (start: number, end: number): Promise<Uint8Array> => blobBytes(file.slice(start, end)),
    chunks: async function* chunks(chunkSize: number, signal?: AbortSignal): AsyncGenerator<Uint8Array> {
      for (let offset = 0; offset < file.size; offset += chunkSize) {
        if (signal?.aborted === true) {
          return;
        }
        yield await blobBytes(file.slice(offset, offset + chunkSize));
      }
    },
  };
}
