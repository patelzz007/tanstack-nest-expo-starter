import type { TodoChange } from "@repo/contracts";

/** One connection to a stream, driven by the test. */
export class FakeStream {
  /** Whether the client gave the body back. A reader that stays is a leak. */
  public isCancelled = false;
  public readonly response: Response;
  private controller: ReadableStreamDefaultController<Uint8Array> | undefined;

  public constructor() {
    const body = new ReadableStream<Uint8Array>({
      start: (controller): void => {
        this.controller = controller;
      },
      cancel: (): void => {
        this.isCancelled = true;
      },
    });
    this.response = new Response(body, { headers: { "content-type": "text/event-stream" } });
  }

  /** Sends text as it is, so that a test can cut an event in two. */
  public write(text: string): void {
    this.writeBytes(new TextEncoder().encode(text));
  }

  /** Sends bytes as they are. After the client has left, they go nowhere. */
  public writeBytes(bytes: Uint8Array): void {
    if (!this.isCancelled) this.controller?.enqueue(bytes);
  }

  /** Sends one change. */
  public send(change: TodoChange): void {
    this.write(`data: ${JSON.stringify(change)}\n\n`);
  }

  /** Sends the sign of life of a quiet stream. */
  public ping(): void {
    this.write("event: ping\ndata: \n\n");
  }

  /** Ends the stream as a server does that restarts. */
  public close(): void {
    this.controller?.close();
  }

  /** Breaks the connection. */
  public break(): void {
    this.controller?.error(new TypeError("Connection reset"));
  }
}
