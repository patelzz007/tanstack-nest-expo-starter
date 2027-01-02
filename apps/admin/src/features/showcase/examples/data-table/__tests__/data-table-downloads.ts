// The files an example's export downloads. The grid's browser sink saves a file as a Blob, an object URL and a
// hidden link it clicks; this keeps each Blob with the link's file name, and stops the click, which jsdom cannot follow.

import { vi } from "vite-plus/test";

/** One downloaded file: its name, its media type and its text. */
export interface DownloadedFile {
  readonly name: string;
  readonly type: string;
  readonly text: () => Promise<string>;
}

/** Catches every download from now on, in the order they are saved. Call it in the test, before the export. */
export function catchDownloads(): readonly DownloadedFile[] {
  const files: DownloadedFile[] = [];
  const blobs = new Map<string, Blob>();
  vi.spyOn(URL, "createObjectURL").mockImplementation((file: Blob | MediaSource): string => {
    const url = `blob:download-${String(blobs.size)}`;
    if (file instanceof Blob) blobs.set(url, file);
    return url;
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation((): void => undefined);
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function keep(this: HTMLAnchorElement): void {
    const blob = blobs.get(this.href);
    if (blob === undefined) return;
    // The byte order mark a CSV file starts with, for spreadsheets, is not part of the text a test reads.
    files.push({ name: this.download, type: blob.type, text: async () => (await blob.text()).replace(/^\uFEFF/u, "") });
  });
  return files;
}
