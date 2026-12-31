import { AUTH_MESSAGES } from "@repo/auth";
import { createCookieSessionStore, ServerCookieWriteError } from "@repo/auth/web/cookie-session-store";
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { here, startBrowser, stopBrowser, visit } from "../../../../../test/auth/app";
import { readSession } from "../../application/auth-queries";
import { SESSION_COOKIE, startAuthGateway } from "../auth-gateway";

// The app's own composition root, not the fake that test/setup.ts puts in its place.
vi.unmock("../auth-gateway");
vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

const server = vi.hoisted(() => ({ cookies: new Map<string, string>() }));

// What TanStack Start gives a server render: the cookies of the request being rendered.
vi.mock("@tanstack/react-start/server", () => ({
  getCookie: (name: string): string | undefined => server.cookies.get(name),
}));

beforeEach(startBrowser);
afterEach(() => {
  stopBrowser();
  document.cookie = `${SESSION_COOKIE}=; Path=/; Max-Age=0`;
  server.cookies.clear();
});

/** An address and a password nobody chose in advance, as someone trying the app would type them. */
const EMAIL = `someone.${Date.now().toString(36)}@example.com`;
// Always meets the password rules: a random tail alone may have no digit, and a form that checks the rules refuses it.
const PASSWORD = `Any-password-7-${Date.now().toString(36)}`;

/** Signs in through the sign-in page with `EMAIL` and `PASSWORD`. */
async function signInByHand(): Promise<void> {
  fireEvent.change(await screen.findByRole("textbox", { name: "Email" }), { target: { value: EMAIL } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: PASSWORD } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

describe("the auth gateway the app is built with", () => {
  it("signs in whoever types an email and a password, in the app's own cookie", async () => {
    const gateway = startAuthGateway();
    await expect(readSession(gateway)).resolves.toBeNull();

    await expect(gateway.signIn({ email: EMAIL, password: PASSWORD })).resolves.toMatchObject({ kind: "signedIn" });

    expect(document.cookie).toContain(`${SESSION_COOKIE}=`);
    await expect(readSession(startAuthGateway())).resolves.toMatchObject({ user: { email: EMAIL, role: "user" } });
  });

  it("reads the session from the request's cookie on the server, and leaves changing it to the browser", async () => {
    await startAuthGateway().signIn({ email: EMAIL, password: PASSWORD });
    const stored = (await createCookieSessionStore({ name: SESSION_COOKIE }).read()) ?? "";
    vi.stubEnv("SSR", true);
    const onServer = startAuthGateway();

    await expect(readSession(onServer)).resolves.toBeNull();
    server.cookies.set(SESSION_COOKIE, stored);
    await expect(readSession(onServer)).resolves.toMatchObject({ user: { email: EMAIL } });
    await expect(onServer.signOut()).rejects.toBeInstanceOf(ServerCookieWriteError);
  });
});

describe("the app, signed in by hand", () => {
  it("opens the page asked for with whatever was typed, then the account pages, and signs out", async () => {
    visit("/auth/login?returnTo=%2Ftodos");
    await signInByHand();

    expect(await screen.findByRole("heading", { level: 1, name: "Todos" })).toBeDefined();

    visit("/account");
    expect(await screen.findByRole("heading", { level: 1, name: "Account" })).toBeDefined();
    expect(screen.getByRole("textbox", { name: "Email" })).toHaveProperty("value", EMAIL);
    expect(screen.getByRole("textbox", { name: "Full name" })).toHaveProperty("value", EMAIL.slice(0, EMAIL.indexOf("@")));

    visit("/account/security");
    expect(await screen.findByRole("heading", { level: 1, name: "Security" })).toBeDefined();
    expect(await screen.findByText(/^No passkeys yet\./u)).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Sign in" })).toBeDefined();
    expect(here()).toBe("/auth/login");
    await expect(readSession(startAuthGateway())).resolves.toBeNull();
  });

  it("asks for an email first when a provider is chosen on a browser that never signed in", async () => {
    visit("/auth/login");
    const providers = await screen.findByRole("group", { name: "Or continue with" });

    fireEvent.click(within(providers).getByRole("button", { name: "GitHub" }));

    expect((await screen.findByRole("alert")).textContent).toContain(AUTH_MESSAGES.providerNotLinked);
    expect(here()).toBe("/auth/login");
  });

  it("asks for an email first when a passkey is used on a browser where none was added", async () => {
    visit("/auth/login");

    fireEvent.click(await screen.findByRole("button", { name: "Use a passkey" }));

    expect((await screen.findByRole("alert")).textContent).toContain(AUTH_MESSAGES.passkeyNotLinked);
  });

  it("sends someone from a page that needs an account to sign in, while nobody is signed in", async () => {
    visit("/account");

    expect(await screen.findByRole("heading", { level: 1, name: "Sign in" })).toBeDefined();
    expect(here()).toBe("/auth/login?returnTo=%2Faccount");
  });
});
