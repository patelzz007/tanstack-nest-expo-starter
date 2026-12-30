/// <reference types="node" />
import { once } from "node:events";
import { createServer, type IncomingHttpHeaders, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { text } from "node:stream/consumers";

import { z } from "zod";

/** One request as the API received it. */
export interface UpstreamRequest {
  readonly method: string | undefined;
  readonly url: string | undefined;
  readonly headers: IncomingHttpHeaders;
  readonly body: string;
}

type Respond = (response: ServerResponse, request: IncomingMessage) => void | Promise<void>;

/** Answers with JSON, as most endpoints do. */
const respondWithJson: Respond = (response) => {
  response.writeHead(201, {
    "content-type": "application/json",
    "cache-control": "no-store",
    "set-cookie": "internal=1",
    "x-powered-by": "Express",
  });
  response.end(JSON.stringify({ success: true, data: { id: 1 }, meta: {} }));
};

/** A real HTTP server in the API's place, because what has to be right is what goes over the wire. */
export class Upstream {
  /** Every request, once its body had arrived. */
  public readonly requests: UpstreamRequest[] = [];
  /** Handles a request before its body is read, in place of the ordinary answer. */
  public takeOver: Respond | undefined;
  private readonly server: Server;

  private constructor() {
    this.server = createServer((request, response): void => void this.answer(request, response));
  }

  /** Starts a server on a free port. */
  public static async start(): Promise<Upstream> {
    const upstream = new Upstream();
    upstream.server.listen(0, "127.0.0.1");
    await once(upstream.server, "listening");
    return upstream;
  }

  /** Where the server listens. */
  public get url(): string {
    const { port } = z.object({ port: z.number() }).parse(this.server.address());
    return `http://127.0.0.1:${port}`;
  }

  /** Stops the server and ends the connections that are still open. */
  public async stop(): Promise<void> {
    this.server.close();
    this.server.closeAllConnections();
    await once(this.server, "close");
  }

  /** Records a request and answers it. */
  private async answer(request: IncomingMessage, response: ServerResponse): Promise<void> {
    if (this.takeOver !== undefined) return this.takeOver(response, request);

    const { method, url, headers } = request;
    this.requests.push({ method, url, headers, body: await text(request) });
    return respondWithJson(response, request);
  }
}
