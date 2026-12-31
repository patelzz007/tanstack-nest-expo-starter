import { browserDownloadSink, browserFileSource, DOWNLOAD_RELEASE_DELAY_MS, type DownloadHost } from "../browser-files";

/** A download host over the test page that records what it was asked to do. */
function recordingHost(): DownloadHost & {
  readonly blobs: Blob[];
  readonly revoked: string[];
  readonly clicks: { readonly href: string; readonly download: string; readonly attached: boolean }[];
  readonly timers: { readonly callback: () => void; readonly delayMs: number }[];
} {
  const blobs: Blob[] = [];
  const revoked: string[] = [];
  const clicks: { href: string; download: string; attached: boolean }[] = [];
  const timers: { callback: () => void; delayMs: number }[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function recordClick(this: HTMLAnchorElement): void {
    clicks.push({ href: this.href, download: this.download, attached: document.body.contains(this) });
  });
  return {
    document,
    createObjectUrl: (blob: Blob): string => {
      blobs.push(blob);
      return `blob:test/${String(blobs.length)}`;
    },
    revokeObjectUrl: (url: string): void => {
      revoked.push(url);
    },
    setTimeout: (callback: () => void, delayMs: number): void => {
      timers.push({ callback, delayMs });
    },
    blobs,
    revoked,
    clicks,
    timers,
  };
}

describe("browserDownloadSink", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("downloads the bytes under a safe name through a hidden link, then releases the URL", async () => {
    const host = recordingHost();
    await browserDownloadSink(host).save({
      name: "../Q1 report.xlsx",
      mediaType: "application/x-test",
      bytes: Uint8Array.from([1, 2, 3]),
    });
    expect(host.clicks).toEqual([{ href: "blob:test/1", download: "Q1 report.xlsx", attached: true }]);
    expect(host.document.body.children.length).toBe(0);
    expect(host.blobs.at(0)?.type).toBe("application/x-test");
    expect([...new Uint8Array((await host.blobs.at(0)?.arrayBuffer()) ?? new ArrayBuffer(0))]).toEqual([1, 2, 3]);
    expect(host.revoked).toEqual([]);
    expect(host.timers.map((timer) => timer.delayMs)).toEqual([DOWNLOAD_RELEASE_DELAY_MS]);
    host.timers.at(0)?.callback();
    expect(host.revoked).toEqual(["blob:test/1"]);
  });

  it("gives a file without an extension a neutral one", async () => {
    const host = recordingHost();
    await browserDownloadSink(host).save({ name: "data", mediaType: "", bytes: new Uint8Array(0) });
    expect(host.clicks.at(0)?.download).toBe("data.bin");
  });

  it("uses the page by default", async () => {
    const created: string[] = [];
    const createObjectURL = URL.createObjectURL;
    const revokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = (): string => {
      created.push("blob:page");
      return "blob:page";
    };
    URL.revokeObjectURL = (url: string): void => {
      created.push(`revoked ${url}`);
    };
    vi.useFakeTimers();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation((): void => {
      created.push("clicked");
    });
    try {
      await browserDownloadSink().save({ name: "a.json", mediaType: "application/json", bytes: new Uint8Array(1) });
      vi.advanceTimersByTime(DOWNLOAD_RELEASE_DELAY_MS);
      expect(created).toEqual(["blob:page", "clicked", "revoked blob:page"]);
    } finally {
      click.mockRestore();
      vi.useRealTimers();
      URL.createObjectURL = createObjectURL;
      URL.revokeObjectURL = revokeObjectURL;
    }
  });
});

describe("browserFileSource", () => {
  const file = new File([Uint8Array.from([1, 2, 3, 4, 5])], "contacts.csv", { type: "text/csv" });

  it("claims the file's name, size and type, and reads a range", async () => {
    const source = browserFileSource(file);
    expect([source.name, source.size, source.mediaType]).toEqual(["contacts.csv", 5, "text/csv"]);
    expect([...(await source.read(1, 3))]).toEqual([2, 3]);
  });

  it("reads in chunks and stops when cancelled", async () => {
    const source = browserFileSource(file);
    const sizes: number[] = [];
    for await (const chunk of source.chunks(2)) {
      sizes.push(chunk.byteLength);
    }
    expect(sizes).toEqual([2, 2, 1]);
    const controller = new AbortController();
    const seen: number[] = [];
    for await (const chunk of source.chunks(2, controller.signal)) {
      seen.push(chunk.byteLength);
      controller.abort();
    }
    expect(seen).toEqual([2]);
  });

  it("names a plain blob unless told", () => {
    expect(browserFileSource(new Blob(["x"])).name).toBe("import");
    expect(browserFileSource(new Blob(["x"]), "pasted.txt").name).toBe("pasted.txt");
  });
});
