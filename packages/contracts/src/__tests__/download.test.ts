import { describe, expect, expectTypeOf, it } from "vite-plus/test";
import { z } from "zod";

import { defineDownload, type DownloadEndpoint, type Endpoint, parseInput, toRequest } from "../index.js";

const download = defineDownload({
  method: "QUERY",
  path: "/reports/:id/export",
  input: { params: z.object({ id: z.string() }), body: z.strictObject({ columns: z.array(z.string()) }) },
  mediaType: "text/csv",
  fileName: "report.csv",
});

describe("defineDownload", () => {
  it("is a read that answers with a file and never waits offline", () => {
    expect(download).toMatchObject({
      kind: "download",
      method: "QUERY",
      shape: "file",
      queueable: false,
      mediaType: "text/csv",
      mediaTypes: ["text/csv"],
      fileName: "report.csv",
    });
    expect(download.output.parse("a,b\r\n")).toBe("a,b\r\n");
    expectTypeOf(download.path).toEqualTypeOf<"/reports/:id/export">();
    expectTypeOf(download).toExtend<DownloadEndpoint>();
    expectTypeOf(download).toExtend<Endpoint>();
  });

  it("lists the other files it may answer with after its own", () => {
    const either = defineDownload({
      method: "GET",
      path: "/reports/export",
      input: {},
      mediaType: "text/csv",
      otherMediaTypes: ["application/pdf"],
      fileName: "report.csv",
    });

    expect(either.mediaTypes).toEqual(["text/csv", "application/pdf"]);
  });

  it("reads and sends its input as a JSON endpoint does", () => {
    const input = { params: { id: "7" }, body: { columns: ["a"] } };

    expect(parseInput(download, input)).toEqual(input);
    expect(() => parseInput(download, { params: { id: "7" }, body: { columns: [1] } })).toThrow(z.ZodError);
    expect(toRequest(download, input)).toEqual({ method: "QUERY", path: "/reports/7/export", body: { columns: ["a"] } });
  });
});
