import { z } from "zod";

import type { SessionStore } from "../ports/session-store";

// The session store of web and admin: one cookie, read on the server for each request and in the browser, so a guard
// sees the same session in both. The browser writes it through `document.cookie`, so it is readable from scripts. Web
// and admin keep the local gateway's record in it until #41, and their tests keep the fake's; neither carries a secret
// or grants access to anything (ADR-0029). #41 decides whether the API client keeps it or an HTTP-only cookie that the
// API sets replaces it.

/** A cookie name the browser and the server agree on: letters, digits, `_` and `-`. */
const CookieNameSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/u);

const SECONDS_PER_DAY = 86_400;
/** As long as a session lives. */
const DEFAULT_MAX_AGE_SECONDS = 30 * SECONDS_PER_DAY;

/** The part of `document` the store uses; a real `document` is one. */
export interface CookieDocument {
  cookie: string;
  readonly location: { readonly protocol: string };
}

export interface CookieSessionStoreOptions {
  /**
   * The cookie's name. Give each app its own, such as `web_session` and `admin_session`: cookies are shared by
   * every port of a host, so two apps on localhost would otherwise sign each other in.
   */
  readonly name: string;
  /**
   * Reads the cookie of the request being rendered, already decoded, as `getCookie(name)` from
   * `@tanstack/react-start/server` does. Give it on the server only: with it the store reads nothing from `document`
   * and refuses to write, because a response cannot be changed from here.
   */
  readonly readServerCookie?: () => string | undefined | Promise<string | undefined>;
  /** How long the browser keeps the cookie. 30 days unless given. */
  readonly maxAgeSeconds?: number;
  /** The browser's `document` unless given; a test passes its own. */
  readonly document?: CookieDocument;
}

/** Thrown when server code tries to change the session cookie, which only the browser does. */
export class ServerCookieWriteError extends Error {
  public override readonly name = "ServerCookieWriteError";

  /** Names the cookie, since the fix is to run the command in the browser. */
  public constructor(cookieName: string) {
    super(`The ${cookieName} cookie is written in the browser, not while rendering on the server`);
  }
}

/** Decodes a cookie value, or gives `null` for a malformed escape, which counts as no session. */
function decodedOrNull(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

/** The value of one cookie in a `document.cookie` string, or `null` when it is not there. */
function cookieValue(cookies: string, name: string): string | null {
  for (const pair of cookies.split(";")) {
    const separator = pair.indexOf("=");
    if (separator !== -1 && pair.slice(0, separator).trim() === name) return decodedOrNull(pair.slice(separator + 1).trim());
  }
  return null;
}

/**
 * Creates the cookie session store. The cookie is `Path=/` so every page sees it, `SameSite=Lax` so a link from
 * another site keeps the session but a form posted from one does not, and `Secure` on https.
 */
export function createCookieSessionStore(options: CookieSessionStoreOptions): SessionStore {
  const name = CookieNameSchema.parse(options.name);
  const { readServerCookie, maxAgeSeconds = DEFAULT_MAX_AGE_SECONDS } = options;

  /** The document to use: given, or the browser's. Read lazily, so a store made on the server never touches it. */
  const documentOf = (): CookieDocument => options.document ?? globalThis.document;

  /** Sets the cookie with the store's attributes; `Max-Age=0` deletes it. */
  const setCookie = (value: string, maxAge: number): void => {
    if (readServerCookie !== undefined) throw new ServerCookieWriteError(name);
    const target = documentOf();
    const secure = target.location.protocol === "https:" ? "; Secure" : "";
    target.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
  };

  return {
    read: async (): Promise<string | null> => {
      if (readServerCookie !== undefined) return (await readServerCookie()) ?? null;
      return cookieValue(documentOf().cookie, name);
    },
    write: async (value: string): Promise<void> => {
      setCookie(value, maxAgeSeconds);
    },
    clear: async (): Promise<void> => {
      setCookie("", 0);
    },
  };
}
