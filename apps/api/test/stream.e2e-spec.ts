import { Controller } from "@nestjs/common";
import { defineStream, type JsonValue } from "@repo/contracts";
import { Observable } from "rxjs";
import { z } from "zod";

import { StreamHandler } from "../src/platform/contract/stream-handler.decorator.js";
import { ApiException } from "../src/platform/errors/api-exception.js";
import { errorOf, send, startApp, type TestApp } from "./support/test-app.js";

const ID = "0b0f3f4e-6c1d-4d3a-9a53-2f7f5f1f7a10";
const ticks = defineStream({
  path: "/fixtures/ticks",
  input: { query: z.object({ topic: z.enum(["a", "full"]) }) },
  event: z.string(),
});

let openStreams = 0;

@Controller()
class TickController {
  /** Counts the streams that are open, or refuses to open one. */
  @StreamHandler(ticks)
  public ticks({ query }: { query: { topic: "a" | "full" } }): Observable<string> {
    if (query.topic === "full") throw new ApiException("SERVICE_UNAVAILABLE", "Full");

    return new Observable((subscriber) => {
      openStreams += 1;
      subscriber.next(query.topic);
      return (): void => {
        openStreams -= 1;
      };
    });
  }
}

/** Reads a stream until the text it has sent so far matches, and returns that text. */
async function readUntil(response: Response, expected: RegExp): Promise<string> {
  let text = "";
  for await (const chunk of response.body?.pipeThrough(new TextDecoderStream()) ?? []) {
    text += chunk;
    if (expected.test(text)) return text;
  }
  return text;
}

describe("streams (e2e)", () => {
  let server: TestApp;

  beforeEach(async () => {
    server = await startApp([TickController]);
  });

  afterEach(async () => {
    await server.app.close();
  });

  it("reports every kind of change to an open stream", async () => {
    const response = await fetch(`${server.origin}/todos/changes`);
    const url = `${server.origin}/todos`;
    await send(url, "POST", { id: ID, title: "Live" });
    await send(`${url}/${ID}`, "PATCH", { done: true });
    await send(`${url}/${ID}`, "DELETE");

    const text = await readUntil(response, /removed.*\n\n/);
    const events = [...text.matchAll(/^data: (?<json>.*)$/gm)].map(({ groups }): JsonValue =>
      z.json().parse(JSON.parse(groups?.json ?? "")),
    );

    expect(response.headers.get("content-type")).toBe("text/event-stream");
    expect(response.headers.get("x-accel-buffering")).toBe("no");
    expect(events).toMatchObject([
      { type: "todo.created.v1", todo: { id: ID, title: "Live", done: false } },
      { type: "todo.updated.v1", todo: { id: ID, done: true } },
      { type: "todo.removed.v1", id: ID },
    ]);
  });

  it("releases the source when the client disconnects", async () => {
    const client = new AbortController();
    const response = await fetch(`${server.origin}/fixtures/ticks?topic=a`, { signal: client.signal });
    expect(openStreams).toBe(1);
    expect(response.status).toBe(200);

    client.abort();

    await vi.waitFor(() => expect(openStreams).toBe(0));
  });

  it("ends the open streams when the server stops", async () => {
    const response = await fetch(`${server.origin}/todos/changes`);
    const [text] = await Promise.all([response.text(), server.app.close()]);

    expect(text.trim()).toBe("");
  });

  it.each([
    { topic: "b", status: 400, code: "VALIDATION_FAILED" },
    { topic: "full", status: 503, code: "SERVICE_UNAVAILABLE" },
  ])("answers with the error envelope when it cannot open: $code", async ({ topic, status, code }) => {
    const reply = await send(`${server.origin}/fixtures/ticks?topic=${topic}`, "GET");

    expect(reply.status).toBe(status);
    expect(errorOf(reply).code).toBe(code);
  });
});
