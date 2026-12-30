// @repo/auth/mock: the gateway that stands in for the API's auth endpoints until #41. Only an app's composition root
// imports it: apps/*/src/features/auth/infrastructure, and apps/mobile/src/runtime. Lint (vite.config.ts) enforces this
// in apps/*/src only. There it refuses the import everywhere else, except in features/todos, whose own blocks replace the
// rule; the todos' application layer still refuses it through its allowlist. Other packages and app tests are not
// checked.
export { createMemorySessionStore } from "./memory-session-store";
export { createMockAuthGateway, demoTokenFor, type MockAuthGatewayOptions } from "./mock-gateway";
export { type MockTokenPurpose, MockTokenPurposeSchema } from "./mock-tokens";
export {
  DEMO_ACCOUNTS,
  DEMO_BACKUP_CODE,
  DEMO_EMAILS,
  DEMO_EXPIRED_TOKEN,
  DEMO_INVITE,
  DEMO_INVITE_TOKEN,
  DEMO_PASSWORD,
  DEMO_RETRY_AFTER_MS,
  DEMO_SCENARIOS,
  DEMO_TWO_FACTOR_CODE,
  type DemoScenario,
} from "./scenarios";
