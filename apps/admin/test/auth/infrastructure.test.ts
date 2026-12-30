import { ServerCookieWriteError } from "@repo/auth/web/cookie-session-store";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { SESSION_COOKIE, startAuthGateway } from "../../src/features/auth/infrastructure/auth-gateway";
import { sessionValue, signInBrowser, signOutBrowser } from "./sessions";

const cookies = vi.hoisted(() => new Map<string, string>());

vi.mock("@tanstack/react-start/server", () => ({ getCookie: (name: string): string | undefined => cookies.get(name) }));

afterEach(() => {
  cookies.clear();
  signOutBrowser();
  vi.unstubAllEnvs();
});

describe("the auth gateway", () => {
  it("reads the session of the request being rendered on the server, and changes nothing there", async () => {
    vi.stubEnv("SSR", true);
    cookies.set(SESSION_COOKIE, await sessionValue("admin"));
    const gateway = startAuthGateway();

    expect((await gateway.getSession())?.user.email).toBe("admin@example.com");
    await expect(gateway.signOut()).rejects.toThrow(ServerCookieWriteError);
  });

  it("reads and writes the browser's cookie in the browser", async () => {
    vi.stubEnv("SSR", false);
    await signInBrowser("user");
    const gateway = startAuthGateway();

    expect((await gateway.getSession())?.user.email).toBe("alex@example.com");
    expect(document.cookie).toContain(SESSION_COOKIE);
  });

  it("keeps the session of the web app apart, under a cookie name of its own", () => {
    expect(SESSION_COOKIE).toBe("admin_mock_session");
  });
});
