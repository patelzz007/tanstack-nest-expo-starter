import { DEMO_PASSWORD, DEMO_SCENARIOS } from "@repo/auth/mock";

import { createAuthRuntime, MOCK_LATENCY_MS } from "../../src/features/auth/infrastructure/auth-runtime";
import { SESSION_KEY } from "../../src/features/auth/infrastructure/secure-session-store";
import { stored } from "../expo-secure-store-fake";

const ALEX = { email: "alex@example.com", password: DEMO_PASSWORD };

describe("the phone's auth runtime", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it("uses the mock gateway, which the screens say", () => {
    expect(createAuthRuntime().gateway.mode).toBe("mock");
  });

  it("keeps a session in secure storage, so that the next launch is still signed in", async () => {
    const launch = createAuthRuntime({ latencyMs: 0 });

    await launch.gateway.signIn(ALEX);

    expect(stored(SESSION_KEY)).toMatch(/^mock\./u);
    const next = createAuthRuntime({ latencyMs: 0 });
    expect(next.session.getSnapshot()).toEqual({ status: "loading" });
    expect(await next.session.refresh()).toMatchObject({ status: "signedIn", session: { user: { email: ALEX.email } } });
  });

  it("is signed out on a phone that never signed in", async () => {
    expect(await createAuthRuntime().session.refresh()).toEqual({ status: "signedOut" });
  });

  it("takes as long as a request would, so that pending states show", async () => {
    jest.useFakeTimers();
    const runtime = createAuthRuntime();
    let isDone = false;

    const signingIn = runtime.gateway.signIn(ALEX).then((): void => {
      isDone = true;
    });
    await jest.advanceTimersByTimeAsync(MOCK_LATENCY_MS - 1);
    expect(isDone).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    await signingIn;

    expect(isDone).toBe(true);
  });

  it("gives the demo note the mock's accounts and codes", () => {
    const demo = createAuthRuntime().demo;

    expect(demo).toMatchObject({
      password: DEMO_PASSWORD,
      twoFactorCode: "123456",
      backupCode: "ABCD-1234",
      scenarios: DEMO_SCENARIOS,
    });
  });

  it("makes the token an emailed link would hold, which the gateway accepts", async () => {
    const { demo, gateway } = createAuthRuntime({ latencyMs: 0 });
    const token = demo?.linkToken("magicLink", ALEX.email) ?? "";

    expect(await gateway.signInWithMagicLink(token)).toMatchObject({ kind: "signedIn" });
  });

  it("names a new account after the name given when registering", async () => {
    const { demo, gateway } = createAuthRuntime({ latencyMs: 0 });
    const token = demo?.linkToken("verifyEmail", "sam@example.com", "Sam Rivera") ?? "";

    expect(await gateway.verifyEmail(token)).toMatchObject({ kind: "signedIn", session: { user: { name: "Sam Rivera" } } });
  });
});
