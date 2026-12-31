import { signIn } from "@repo/auth";
import { TEST_PASSWORD } from "@repo/auth/testing";

import { fakeAuthGateway } from "../../../../../test/auth/fake-gateway";
import { stored } from "../../../../../test/expo-secure-store-fake";
import { createAuthRuntime } from "../auth-runtime";
import { SESSION_KEY } from "../secure-session-store";

const ALEX = { email: "alex@example.com", password: TEST_PASSWORD };

// The app's own composition root, not the fake that jest.setup.ts puts in its place.
jest.unmock("../auth-runtime");

describe("the phone's auth runtime", () => {
  it("signs in whatever is typed until #41, into secure storage, where the next launch finds it", async () => {
    const { gateway, session } = createAuthRuntime();
    expect(await session.refresh()).toEqual({ status: "signedOut" });

    expect(await signIn(gateway, { email: "sam@example.com", password: "Typed-on-the-phone-1" })).toMatchObject({ kind: "go" });

    expect(stored(SESSION_KEY)).toContain("sam@example.com");
    expect(await createAuthRuntime().session.refresh()).toMatchObject({
      status: "signedIn",
      session: { user: { email: "sam@example.com", role: "user" } },
    });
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
