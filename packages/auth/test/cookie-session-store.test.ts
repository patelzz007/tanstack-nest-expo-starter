/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from "vite-plus/test";

import type { SessionStore } from "../src/index";
import { createMockAuthGateway, DEMO_EMAILS, DEMO_PASSWORD } from "../src/mock/index";
import { type CookieDocument, createCookieSessionStore, ServerCookieWriteError } from "../src/web/cookie-session-store";

/** A document that records what was written to `cookie` instead of keeping it. */
function recordingDocument(protocol: string): CookieDocument & { readonly written: string[] } {
  const written: string[] = [];
  return {
    written,
    location: { protocol },
    get cookie(): string {
      return "";
    },
    set cookie(value: string) {
      written.push(value);
    },
  };
}

afterEach(async () => {
  await createCookieSessionStore({ name: "web_mock_session" }).clear();
  document.cookie = "other=; Path=/; Max-Age=0";
});

describe("createCookieSessionStore in the browser", () => {
  it("writes, reads back and clears its cookie, leaving other cookies alone", async () => {
    const store = createCookieSessionStore({ name: "web_mock_session" });
    document.cookie = "other=1; Path=/";

    expect(await store.read()).toBeNull();
    await store.write("mock.abc-_");
    expect(await store.read()).toBe("mock.abc-_");
    expect(document.cookie).toContain("other=1");

    await store.clear();
    expect(await store.read()).toBeNull();
    expect(document.cookie).toContain("other=1");
  });

  it("keeps a value that needs escaping as it was", async () => {
    const store = createCookieSessionStore({ name: "web_mock_session" });

    await store.write("a b;c=d");
    expect(await store.read()).toBe("a b;c=d");
  });

  it("does not read another app's cookie", async () => {
    await createCookieSessionStore({ name: "admin_mock_session" }).write("admin");

    expect(await createCookieSessionStore({ name: "web_mock_session" }).read()).toBeNull();
    await createCookieSessionStore({ name: "admin_mock_session" }).clear();
  });

  it("reads a malformed escape, or a cookie without a value, as no session", async () => {
    const malformed = { cookie: "web_mock_session=%E0%A4%A", location: { protocol: "http:" } };
    const bare = { cookie: "web_mock_session; other=1", location: { protocol: "http:" } };

    expect(await createCookieSessionStore({ name: "web_mock_session", document: malformed }).read()).toBeNull();
    expect(await createCookieSessionStore({ name: "web_mock_session", document: bare }).read()).toBeNull();
  });

  it("sets Path, Max-Age and SameSite, and Secure on https only", async () => {
    const plain = recordingDocument("http:");
    const secure = recordingDocument("https:");

    await createCookieSessionStore({ name: "web_mock_session", document: plain }).write("v");
    await createCookieSessionStore({ name: "web_mock_session", document: secure, maxAgeSeconds: 60 }).write("v");
    await createCookieSessionStore({ name: "web_mock_session", document: secure }).clear();

    expect(plain.written).toEqual(["web_mock_session=v; Path=/; Max-Age=2592000; SameSite=Lax"]);
    expect(secure.written).toEqual([
      "web_mock_session=v; Path=/; Max-Age=60; SameSite=Lax; Secure",
      "web_mock_session=; Path=/; Max-Age=0; SameSite=Lax; Secure",
    ]);
  });

  it("refuses a name a cookie cannot carry", () => {
    expect(() => createCookieSessionStore({ name: "web session" })).toThrow();
  });

  it("keeps the mock's session across a reload", async () => {
    const before = createMockAuthGateway({ sessionStore: createCookieSessionStore({ name: "web_mock_session" }) });
    await before.signIn({ email: DEMO_EMAILS.signsIn, password: DEMO_PASSWORD });

    const after = createMockAuthGateway({ sessionStore: createCookieSessionStore({ name: "web_mock_session" }) });
    expect((await after.getSession())?.user.email).toBe(DEMO_EMAILS.signsIn);
  });
});

describe("createCookieSessionStore on the server", () => {
  it("reads the request's cookie and nothing from the document", async () => {
    document.cookie = "web_mock_session=from-document; Path=/";
    const store = createCookieSessionStore({ name: "web_mock_session", readServerCookie: () => "from-request" });
    const asynchronous = createCookieSessionStore({ name: "web_mock_session", readServerCookie: async () => undefined });

    expect(await store.read()).toBe("from-request");
    expect(await asynchronous.read()).toBeNull();
  });

  it("refuses to write, since a response cannot be changed from here", async () => {
    const store: SessionStore = createCookieSessionStore({ name: "web_mock_session", readServerCookie: () => undefined });

    await expect(store.write("v")).rejects.toBeInstanceOf(ServerCookieWriteError);
    await expect(store.clear()).rejects.toThrow("The web_mock_session cookie is written in the browser");
  });

  it("lets a server render of the mock read the session the browser wrote", async () => {
    await createMockAuthGateway({ sessionStore: createCookieSessionStore({ name: "web_mock_session" }) }).signIn({
      email: DEMO_EMAILS.signsIn,
      password: DEMO_PASSWORD,
    });
    const cookie = await createCookieSessionStore({ name: "web_mock_session" }).read();
    const server = createMockAuthGateway({
      sessionStore: createCookieSessionStore({ name: "web_mock_session", readServerCookie: () => cookie ?? undefined }),
    });

    expect((await server.getSession())?.user.email).toBe(DEMO_EMAILS.signsIn);
  });
});
