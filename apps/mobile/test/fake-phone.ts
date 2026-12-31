// What the app needs from outside, for the tests: the API, the phone's storage and its connection. jest.setup.ts puts it
// in the place of the native modules and resets it before every test, so an app that is rendered twice in one test is an
// app that was closed and opened again.

import { contract, type Todo } from "@repo/contracts";
import type { FetchFunction } from "@repo/query";
import type { StorageAdapter } from "@repo/query/offline";

import { type ReceivedCall, success } from "../../../packages/query/test/fake-api";
import { FakeTodoApi } from "../../../packages/query/test/fake-todo-api";
import { todo } from "../../../packages/query/test/fixtures";
import { FakeStorage } from "../../../packages/query/test/offline/fake-device";

/** What NetInfo reports, as far as the app reads it. */
interface Connection {
  readonly isConnected: boolean | null;
}

/** The todos the server starts with, newest first in its answers. Two fit on a page. */
export const SEED: readonly Todo[] = [
  todo(1, { title: "Buy milk" }),
  todo(2, { title: "Buy oats", done: true }),
  todo(3, { title: "Call Ann" }),
];

/** The API with its health check. */
class FakeServer extends FakeTodoApi {
  /** How long the API says it has been up, in seconds. */
  public uptime = 180;

  public constructor() {
    super(SEED);
    const answerTodos = this.handler;
    this.handler = (call: ReceivedCall): Response | Promise<Response> =>
      call.path === "/health"
        ? success(contract.health.check, { status: "ok", uptime: this.uptime, timestamp: 1 })
        : answerTodos(call);
  }
}

let server = new FakeServer();
let storage = new FakeStorage();
let connection: Connection = { isConnected: true };
const listeners = new Set<(connection: Connection) => void>();

/** The API of this test. */
export function currentServer(): FakeServer {
  return server;
}

/** The storage of this test. */
export function currentStorage(): FakeStorage {
  return storage;
}

/** Changes the phone's connection. `null` is what NetInfo reports while it does not know. */
export function setConnected(isConnected: boolean | null): void {
  connection = { isConnected };
  for (const listener of listeners) listener(connection);
}

/** Starts a test with a new server, an empty storage and a connection. */
export function reset(): void {
  server = new FakeServer();
  storage = new FakeStorage();
  connection = { isConnected: true };
  listeners.clear();
}

/** In the place of `@react-native-community/netinfo`. */
export const netInfo = {
  addEventListener: (listener: (connection: Connection) => void): (() => void) => {
    listeners.add(listener);
    listener(connection);
    return (): void => void listeners.delete(listener);
  },
};

/** In the place of `expo/fetch`. */
export const network: { readonly fetch: FetchFunction } = { fetch: async (url, init) => server.fetch(url, init) };

/** In the place of AsyncStorage. */
export const asyncStorage: StorageAdapter = {
  getItem: async (key) => storage.getItem(key),
  setItem: async (key, value) => storage.setItem(key, value),
  removeItem: async (key) => storage.removeItem(key),
};
