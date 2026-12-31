// @repo/auth/testing: a fake of the API's auth endpoints, for tests only. It keeps its state in the session store and
// in the tokens it hands out, and its fixed accounts reach every state of every screen. No app ships it: each app wires
// the unconnected gateway of @repo/auth until #41, and its tests put this fake in its place. Lint (vite.config.ts)
// refuses the import in apps/*/src and packages/*/src, except in this folder.
export {
  TEST_ACCOUNTS,
  TEST_BACKUP_CODE,
  TEST_EMAILS,
  TEST_EXPIRED_TOKEN,
  TEST_INVITE,
  TEST_INVITE_TOKEN,
  TEST_PASSWORD,
  TEST_RETRY_AFTER_MS,
  TEST_TWO_FACTOR_CODE,
} from "./accounts";
export { createFakeAuthGateway, type FakeAuthGatewayOptions, testTokenFor } from "./fake-gateway";
export { type FakeTokenPurpose, FakeTokenPurposeSchema } from "./fake-tokens";
export { createMemorySessionStore } from "./memory-session-store";
