import { AUTH_MESSAGES, AuthNotConnectedError, signIn } from "@repo/auth";
import { TEST_PASSWORD } from "@repo/auth/testing";

import { createAuthRuntime } from "../../../src/features/auth/infrastructure/auth-runtime";
import { SESSION_KEY } from "../../../src/features/auth/infrastructure/secure-session-store";
import { stored } from "../../expo-secure-store-fake";
import { fakeAuthGateway } from "../fake-gateway";

const ALEX = { email: "alex@example.com", password: TEST_PASSWORD };

// The app's own composition root, not the fake that jest.setup.ts puts in its place.
jest.unmock("../../../src/features/auth/infrastructure/auth-runtime");

describe("the phone's auth runtime", () => {
  it("connects to no server until #41: nobody is signed in, and signing in says so", async () => {
    const { gateway, session } = createAuthRuntime();

    expect(await session.refresh()).toEqual({ status: "signedOut" });
    await expect(gateway.signIn(ALEX)).rejects.toBeInstanceOf(AuthNotConnectedError);
    expect(await signIn(gateway, ALEX)).toEqual({ kind: "error", message: AUTH_MESSAGES.notConnected });
  });

  it("runs on the gateway it is given, whose session a later launch reads from secure storage", async () => {
    const launch = createAuthRuntime({ gateway: fakeAuthGateway() });

    await launch.gateway.signIn(ALEX);

    expect(stored(SESSION_KEY)).toBeDefined();
    const next = createAuthRuntime({ gateway: fakeAuthGateway() });
    expect(next.session.getSnapshot()).toEqual({ status: "loading" });
    expect(await next.session.refresh()).toMatchObject({ status: "signedIn", session: { user: { email: ALEX.email } } });
  });
});
