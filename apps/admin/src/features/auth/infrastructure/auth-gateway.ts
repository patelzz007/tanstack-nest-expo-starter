// The composition root of the auth feature: the one place that chooses the adapter behind the gateway. Until #41 wires
// in the API's client, that is the unconnected gateway: nobody is signed in, and every form says that sign-in is not
// connected yet. #41 replaces this file's body; nothing that calls `startAuthGateway` changes.
import { type AuthGateway, createUnconnectedAuthGateway } from "@repo/auth";

/** Builds the gateway of one server render or one browser tab. */
export function startAuthGateway(): AuthGateway {
  return createUnconnectedAuthGateway();
}
