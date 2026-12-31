import { Controller } from "@nestjs/common";
import { defineUpload, item, type JsonValue, parseOutput } from "@repo/contracts";
import { z } from "zod";

import { type UploadedFile, UploadHandler } from "../src/platform/contract/upload-handler.decorator.js";
import { errorOf, type Reply, startApp, type TestApp } from "./support/test-app.js";

const MAX_BYTES = 16;
const KEY = "7f0f3f4e-6c1d-4d3a-9a53-2f7f5f1f7a10";

const avatar = defineUpload({
  path: "/fixtures/avatars/:owner",
  input: { params: z.object({ owner: z.string().max(5) }) },
  file: { mimeTypes: ["image/png"], maxBytes: MAX_BYTES },
  output: item(z.object({ owner: z.string(), name: z.string(), text: z.string() })),
});

let uploads = 0;

@Controller()
class AvatarController {
  /** Returns what it received. */
  @UploadHandler(avatar)
  public upload(
    { params }: { params: { owner: string } },
    { name, content }: UploadedFile,
  ): { owner: string; name: string; text: string } {
    uploads += 1;
    return { owner: params.owner, name, text: content.toString("utf8") };
  }
}

/** A form with one file. */
function form(content: string, { type = "image/png", name = "me.png", field = "file" } = {}): FormData {
  const data = new FormData();
  data.append(field, new File([content], name, { type }));
  return data;
}

describe("uploads (e2e)", () => {
  let server: TestApp;

  beforeAll(async () => {
    server = await startApp([AvatarController]);
  });

  afterAll(async () => {
    await server.app.close();
  });

  beforeEach(() => {
    uploads = 0;
  });

  /** Sends a form. */
  const upload = async (body: FormData | string, headers: Record<string, string> = {}, owner = "ada"): Promise<Reply> => {
    const response = await fetch(`${server.origin}/fixtures/avatars/${owner}`, { method: "POST", body, headers });
    const json: JsonValue = z.json().parse(await response.json());
    return { status: response.status, headers: response.headers, json };
  };

  it("hands the handler the input and the file", async () => {
    const reply = await upload(form("x".repeat(MAX_BYTES), { name: "../../é.png" }));

    expect(reply.status).toBe(201);
    expect(parseOutput(avatar, reply.json)).toEqual({ owner: "ada", name: "é.png", text: "x".repeat(MAX_BYTES) });
  });

  it.each([
    { name: "too large", body: form("x".repeat(MAX_BYTES + 1)), status: 413, code: "PAYLOAD_TOO_LARGE" },
    { name: "of another type", body: form("x", { type: "image/svg+xml" }), status: 415, code: "UNSUPPORTED_MEDIA_TYPE" },
    { name: "in another field", body: form("x", { field: "other" }), status: 400, code: "VALIDATION_FAILED" },
    { name: "not in a form", body: "x", status: 415, code: "UNSUPPORTED_MEDIA_TYPE" },
  ])("refuses a file that is $name", async ({ body, status, code }) => {
    const reply = await upload(body);

    expect(reply.status).toBe(status);
    expect(errorOf(reply).code).toBe(code);
    expect(uploads).toBe(0);
  });

  it("names what is wrong with an empty file, a missing file or a bad parameter", async () => {
    expect(errorOf(await upload(form(""))).fieldErrors).toEqual({ size: ["File must not be empty"] });
    expect(errorOf(await upload(new FormData())).fieldErrors).toEqual({ file: ["Choose a file"] });
    expect(Object.keys(errorOf(await upload(form("x"), {}, "far-too-long")).fieldErrors)).toEqual(["params.owner"]);
  });

  it("refuses a second file and text fields", async () => {
    const twoFiles = form("x");
    twoFiles.append("file", new File(["y"], "b.png", { type: "image/png" }));
    const withText = form("x");
    withText.append("note", "hello");

    expect([(await upload(twoFiles)).status, (await upload(withText)).status]).toEqual([400, 400]);
  });

  it("compares the file when an idempotency key is repeated", async () => {
    const headers = { "idempotency-key": KEY };
    const first = await upload(form("same"), headers);
    const again = await upload(form("same"), headers);
    const other = await upload(form("different"), headers);

    expect(again.json).toEqual(first.json);
    expect(other.status).toBe(409);
    expect(uploads).toBe(1);
  });
});
