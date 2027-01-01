import { vi } from "vite-plus/test";

// Every test's router signs in through the fake, whose fixed accounts reach every state, not the app's local gateway.
// A test of the app's own gateway calls `vi.unmock` with the same path.
vi.mock("../src/features/auth/infrastructure/auth-gateway", async () => {
  const { startFakeAuthGateway } = await import("./auth/fake-gateway");
  return { startAuthGateway: startFakeAuthGateway };
});
