import { vi } from "vite-plus/test";

// Every test's router signs in through the fake, whose fixed accounts reach every state, not the app's local gateway.
// A test of the app's own gateway calls `vi.unmock` with the same path.
vi.mock("../src/features/auth/infrastructure/auth-gateway", async () => {
  const { startFakeAuthGateway } = await import("./auth/fake-gateway");
  return { startAuthGateway: startFakeAuthGateway };
});

/** jsdom has no ResizeObserver, which the data table measures its header with. This one observes nothing. */
class ResizeObserverStub {
  /** Observes nothing: jsdom lays nothing out. */
  public observe(): void {}

  /** Stops observing nothing. */
  public unobserve(): void {}

  /** Lets go of nothing. */
  public disconnect(): void {}
}

// Defined, not stubbed: a test's `vi.unstubAllGlobals()` must leave it in place.
globalThis.ResizeObserver = ResizeObserverStub;
