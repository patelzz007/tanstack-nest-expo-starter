import { vi } from "vite-plus/test";

// Every test's router signs in through the fake, not the app's unconnected gateway. A test of the unconnected gateway
// itself calls `vi.unmock` with the same path.
vi.mock("../src/features/auth/infrastructure/auth-gateway", async () => {
  const { startFakeAuthGateway } = await import("./auth/fake-gateway");
  return { startAuthGateway: startFakeAuthGateway };
});
