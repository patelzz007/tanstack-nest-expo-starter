import type { Endpoint, EndpointArgs, EndpointInput } from "@repo/contracts";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { Observable } from "rxjs";

import type { CreateId } from "./ports.js";
import type { Connection } from "./transport/connection.js";

/** Where an endpoint sits in the contract, such as `["todos", "list"]`. Every key starts with it. */
export type EndpointName = readonly [resource: string, action: string];

/** The arguments of a call that also takes options: the input may be left out when the endpoint needs none. */
export type CallArgs<TEndpoint extends Endpoint, TOptions> =
  [] extends EndpointArgs<TEndpoint>
    ? [input?: EndpointInput<TEndpoint>, options?: TOptions]
    : [input: EndpointInput<TEndpoint>, options?: TOptions];

/** What the endpoints of one client share. */
export interface Runtime {
  readonly connection: Connection;
  readonly queryClient: QueryClient;
  readonly createId: CreateId;
  /** Whether changes made offline wait and are sent later, one at a time. */
  readonly queuesChanges: boolean;
  /** Whether streams may be connected at the moment. */
  readonly streamsAllowed: Observable<boolean>;
  /** The keys of all data that may be out of date after something happened to the resource of this key. */
  readonly outdatedKeys: (key: QueryKey) => readonly QueryKey[];
}
