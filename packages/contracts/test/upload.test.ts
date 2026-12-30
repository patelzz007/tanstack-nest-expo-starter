import { describe, expect, expectTypeOf, it } from "vite-plus/test";
import { z } from "zod";

import { defineUpload, encodeOutput, fileInfoSchema, item, toRequest, UPLOAD_FIELD } from "../src/index.js";

const upload = defineUpload({
  path: "/users/:id/avatar",
  input: { params: z.object({ id: z.string() }) },
  file: { mimeTypes: ["image/png", "image/webp"], maxBytes: 1000 },
  output: item(z.object({ url: z.url() })),
});

describe("defineUpload", () => {
  it("is a POST that never waits offline", () => {
    expect(upload).toMatchObject({ kind: "upload", method: "POST", shape: "item", queueable: false });
    expect(UPLOAD_FIELD).toBe("file");
    expectTypeOf(upload.path).toEqualTypeOf<"/users/:id/avatar">();
  });

  it("builds a request without a body, because the file is the body", () => {
    expect(toRequest(upload, { params: { id: "7" } })).toEqual({ method: "POST", path: "/users/7/avatar" });
  });

  it("answers with the success envelope", () => {
    const data = { url: "https://cdn.test/7.png" };

    expect(encodeOutput(upload, data)).toEqual({ success: true, data, meta: {} });
  });
});

describe("fileInfoSchema", () => {
  const schema = fileInfoSchema(upload.file);

  it("accepts a file within the rules, up to the size limit", () => {
    expect(schema.parse({ name: "me.png", type: "image/png", size: 1000 })).toEqual({
      name: "me.png",
      type: "image/png",
      size: 1000,
    });
  });

  it("reads a browser File", () => {
    expect(schema.safeParse(new File(["png"], "me.png", { type: "image/png" })).success).toBe(true);
  });

  it.each([
    ["another type", { name: "me.gif", type: "image/gif", size: 1 }, "File type must be one of: image/png, image/webp"],
    ["a file that is too large", { name: "me.png", type: "image/png", size: 1001 }, "File must be at most 1000 bytes"],
    ["an empty file", { name: "me.png", type: "image/png", size: 0 }, "File must not be empty"],
  ])("rejects %s and says why", (_reason, file, message) => {
    expect(schema.safeParse(file).error?.issues.map((issue) => issue.message)).toEqual([message]);
  });
});
