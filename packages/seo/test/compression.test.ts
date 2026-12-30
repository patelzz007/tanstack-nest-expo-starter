import { constants, gunzipSync } from "node:zlib";

import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { compressResponse } from "../src/compression.js";

const BODY = "<p>page</p>".repeat(100);

/** A request from a client that says what it accepts. */
const asking = (encoding?: string): Request =>
  new Request("http://localhost/", { headers: encoding === undefined ? {} : { "accept-encoding": encoding } });

/** A rendered page, as the server produces it. */
const page = (headers: Record<string, string> = { "content-type": "text/html; charset=utf-8" }): Response =>
  new Response(BODY, { status: 404, headers: { "content-length": String(BODY.length), ...headers } });

describe("compressResponse", () => {
  it("gzips a page for a client that accepts it, keeping its status", async () => {
    const response = compressResponse(asking("br, gzip;q=0.8"), page());

    expect(response.status).toBe(404);
    expect(response.headers.get("content-encoding")).toBe("gzip");
    expect(response.headers.get("content-length")).toBeNull();
    expect(response.headers.get("vary")).toBe("accept-encoding");
    expect(gunzipSync(await response.arrayBuffer()).toString()).toBe(BODY);
  });

  it.each([undefined, "br", "gzip;q=0"])("leaves the page as it is for a client that accepts %s", async (encoding) => {
    const response = compressResponse(asking(encoding), page());

    expect(response.headers.get("content-encoding")).toBeNull();
    expect(response.headers.get("vary")).toBe("accept-encoding");
    await expect(response.text()).resolves.toBe(BODY);
  });

  it.each([
    ["an image", page({ "content-type": "image/png" })],
    ["a live stream", page({ "content-type": "text/event-stream; charset=utf-8" })],
    ["a response with no type", new Response(new Uint8Array([1]))],
    ["an empty response", new Response(null, { status: 204, headers: { "content-type": "text/plain" } })],
    ["a response already encoded", page({ "content-type": "text/html", "content-encoding": "br" })],
  ])("passes %s through untouched", (_kind, original) => {
    expect(compressResponse(asking("gzip"), original)).toBe(original);
  });

  it("sends the first part of a streamed page before the rest is ready", async () => {
    let finish = (): void => {};
    const body = new ReadableStream<Uint8Array>({
      start: (controller): void => {
        controller.enqueue(new TextEncoder().encode("<header>shell</header>"));
        finish = (): void => controller.close();
      },
    });
    const response = compressResponse(asking("gzip"), new Response(body, { headers: { "content-type": "text/html" } }));
    const reader = response.body?.getReader();

    const received: Uint8Array[] = [];
    let text = "";
    // The page is still open here, so the shell can only arrive if each chunk is flushed.
    while (!text.includes("shell")) {
      const next = await reader?.read();
      received.push(z.instanceof(Uint8Array).parse(next?.value));
      text = gunzipSync(Buffer.concat(received), { finishFlush: constants.Z_SYNC_FLUSH }).toString();
    }

    expect(text).toBe("<header>shell</header>");
    finish();
    await reader?.cancel();
  });

  it("fails the response when the page fails to render", async () => {
    const body = new ReadableStream<Uint8Array>({ start: (controller): void => controller.error(new Error("broken page")) });
    const response = compressResponse(asking("gzip"), new Response(body, { headers: { "content-type": "text/html" } }));

    await expect(response.text()).rejects.toThrow();
  });
});
