import { createCookieSessionStore, ServerCookieWriteError } from "@repo/auth/web/cookie-session-store";
import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { address, resetBrowser, stubBrowser, visit } from "../../../../../test/auth/app";
import { SESSION_COOKIE, startAuthGateway } from "../auth-gateway";

// The app's own composition root, not the fake that test/setup-auth.ts puts in its place.
vi.unmock("../auth-gateway");
vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

const server = vi.hoisted(() => ({ cookies: new Map<string, string>() }));

// What TanStack Start gives a server render: the cookies of the request being rendered.
vi.mock("@tanstack/react-start/server", () => ({
  getCookie: (name: string): string | undefined => server.cookies.get(name),
}));

beforeEach(stubBrowser);
afterEach(() => {
  resetBrowser();
  document.cookie = `${SESSION_COOKIE}=; Path=/; Max-Age=0`;
  server.cookies.clear();
});

/** An address and a password nobody chose in advance, as someone trying the app would type them. */
const EMAIL = `someone.${Date.now().toString(36)}@example.com`;
// Always meets the password rules: a random tail alone may have no digit, and a form that checks the rules refuses it.
const PASSWORD = `Any-password-7-${Date.now().toString(36)}`;

/** Signs in through the sign-in page with `EMAIL` and `PASSWORD`. */
async function signInByHand(): Promise<void> {
  await userEvent.type(await screen.findByRole("textbox", { name: "Email" }), EMAIL);
  await userEvent.type(screen.getByLabelText("Password"), PASSWORD);
  await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

describe("the auth gateway the admin app is built with", () => {
  it("signs in whoever types an email and a password, as an admin, in the app's own cookie", async () => {
    const gateway = startAuthGateway();
    await expect(gateway.getSession()).resolves.toBeNull();

    await gateway.signIn({ email: EMAIL, password: PASSWORD });

    await expect(startAuthGateway().getSession()).resolves.toMatchObject({ user: { email: EMAIL, role: "admin" } });
  });

  it("reads the session from the request's cookie on the server, and leaves changing it to the browser", async () => {
    await startAuthGateway().signIn({ email: EMAIL, password: PASSWORD });
    const stored = (await createCookieSessionStore({ name: SESSION_COOKIE }).read()) ?? "";
    vi.stubEnv("SSR", true);
    const onServer = startAuthGateway();

    await expect(onServer.getSession()).resolves.toBeNull();
    server.cookies.set(SESSION_COOKIE, stored);
    await expect(onServer.getSession()).resolves.toMatchObject({ user: { email: EMAIL } });
    await expect(onServer.signOut()).rejects.toBeInstanceOf(ServerCookieWriteError);
  });
});

describe("the admin app, signed in by hand", () => {
  it("opens the page asked for with whatever was typed, then the account pages, and signs out", async () => {
    visit("/auth/login?returnTo=%2Ftodos");
    await signInByHand();

    expect(await screen.findByRole("heading", { level: 1, name: "Todos" })).toBeDefined();

    visit("/account");
    expect(await screen.findByRole("heading", { level: 1, name: "Account" })).toBeDefined();
    expect(screen.getByRole("textbox", { name: "Email" })).toHaveProperty("value", EMAIL);

    visit("/account/security");
    expect(await screen.findByRole("heading", { level: 1, name: "Security" })).toBeDefined();
    expect(await screen.findByText(/^No passkeys yet\./u)).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Sign in to admin" })).toBeDefined();
    await expect(startAuthGateway().getSession()).resolves.toBeNull();
  });

  it("opens an invitation for the address last typed here, naming nobody as its sender", async () => {
    visit("/auth/accept-invite?token=from-an-email");
    expect(await screen.findByRole("heading", { level: 1, name: "This invitation has expired" })).toBeDefined();

    await startAuthGateway().requestMagicLink({ email: EMAIL });
    visit("/auth/accept-invite?token=from-an-email");

    expect(await screen.findByRole("heading", { level: 1, name: "Accept your invitation" })).toBeDefined();
    expect(screen.getByText("You are invited to the admin app.", { exact: false })).toBeDefined();
    expect(screen.getByRole("textbox", { name: "Email" })).toHaveProperty("value", EMAIL);
    await userEvent.type(screen.getByRole("textbox", { name: "Full name" }), "Sam Okafor");
    await userEvent.type(screen.getByLabelText("Password"), PASSWORD);
    await userEvent.type(screen.getByLabelText("Confirm password"), `${PASSWORD}{Enter}`);

    expect(await screen.findByText("API status: ok")).toBeDefined();
    expect(address()).toBe("/");
    await expect(startAuthGateway().getSession()).resolves.toMatchObject({ user: { name: "Sam Okafor", role: "admin" } });
  });

  it("sends someone to sign in from a page only admins may open, while nobody is signed in", async () => {
    visit("/account");

    expect(await screen.findByRole("heading", { level: 1, name: "Sign in to admin" })).toBeDefined();
    expect(address()).toBe("/auth/login?returnTo=%2Faccount");
  });
});
