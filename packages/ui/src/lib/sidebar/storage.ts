const DEFAULT_COOKIE_NAME = "sidebar_state";
const DEFAULT_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

/** Injectable persistence for sidebar open/collapsed state (rule 9 — smart parent can own storage). */
export interface SidebarStorageAdapter {
  read(): boolean | null;
  write(open: boolean): void;
}

export interface CreateCookieSidebarStorageOptions {
  readonly cookieName?: string;
  readonly maxAgeSeconds?: number;
  /** Adds `Secure`. Defaults to whether the page itself is served over https. */
  readonly secure?: boolean;
}

/**
 * The open state a `Cookie` header (or `document.cookie`) holds, or `null` when it holds none. A server passes what it
 * reads from the request as `SidebarProvider`'s `defaultOpen`, so that it renders the sidebar as people left it.
 */
export function readSidebarCookie(cookies: string, cookieName: string = DEFAULT_COOKIE_NAME): boolean | null {
  const encoded = new RegExp(`(?:^|; )${cookieName}=(?<value>[^;]*)`).exec(cookies)?.groups?.value;
  if (encoded === undefined) {
    return null;
  }
  const value = decodeURIComponent(encoded);
  if (value === "true") {
    return true;
  }
  if (value === "false") {
    return false;
  }
  return null;
}

/** Default adapter — persists open state in a browser cookie. */
export function createCookieSidebarStorage(options: CreateCookieSidebarStorageOptions = {}): SidebarStorageAdapter {
  const cookieName = options.cookieName ?? DEFAULT_COOKIE_NAME;
  const maxAgeSeconds = options.maxAgeSeconds ?? DEFAULT_MAX_AGE_SECONDS;

  return {
    read(): boolean | null {
      return globalThis.document === undefined ? null : readSidebarCookie(document.cookie, cookieName);
    },
    write(open: boolean): void {
      if (globalThis.document === undefined) {
        return;
      }
      // `Secure` on https so the cookie never travels over plain http; SameSite keeps it first-party.
      const isSecure = options.secure ?? window.location.protocol === "https:";
      const secure = isSecure ? "; Secure" : "";
      document.cookie = `${cookieName}=${String(open)}; path=/; max-age=${String(maxAgeSeconds)}; SameSite=Lax${secure}`;
    },
  };
}

/** No-op storage for controlled sidebars (parent owns persistence). */
export function createNoopSidebarStorage(): SidebarStorageAdapter {
  return {
    read(): boolean | null {
      return null;
    },
    write(): void {
      /* noop */
    },
  };
}
