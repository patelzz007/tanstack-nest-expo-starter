// Who may open which admin page, and where everyone else goes. The routes ask this layer and carry out the answer with
// the router, so the rule is written once and holds on the server and in the browser alike.
import { safeReturnTo } from "@repo/auth";
import { RoleSchema, type Session, type SessionUser } from "@repo/contracts";

/** Where a signed-in admin lands when no page asked for them. */
export const ADMIN_HOME = "/";
/** The sign-in page, which takes the page to return to as `?returnTo=`. */
export const SIGN_IN_PATH = "/auth/login";
/** Where an account without the admin role is told so, and can sign out to try another. */
export const NO_ACCESS_PATH = "/auth/no-access";

/** Whether anyone may open a page, or only a signed-in admin. */
export type PageAccess = "public" | "admin";

/**
 * Every route of the admin app, by its path as the router names it, with who may open it. The component showcase stays
 * public, as #31 asks: only copying its code needs an account. A test walks the router, so a new route that is missing
 * here fails CI instead of going out unguarded.
 */
export const PAGE_ACCESS: ReadonlyMap<string, PageAccess> = new Map<string, PageAccess>([
  ["/", "admin"],
  ["/todos", "admin"],
  // The layout of the account pages guards them both.
  ["/account", "admin"],
  ["/account/security", "admin"],
  ["/components", "public"],
  ["/components/$family", "public"],
  ["/components/$family/$part", "public"],
  ["/components/$family/docs", "public"],
  // The layout of the sign-in pages, and the pages themselves. Each of them guards itself.
  ["/auth", "public"],
  ["/auth/login", "public"],
  ["/auth/2fa", "public"],
  ["/auth/forgot-password", "public"],
  ["/auth/reset-password", "public"],
  ["/auth/magic-link", "public"],
  ["/auth/accept-invite", "public"],
  [NO_ACCESS_PATH, "public"],
  ["/api/$", "public"],
  ["/robots.txt", "public"],
  ["/sitemap.xml", "public"],
]);

/** What a visit to a page leads to: the page is shown, or the visitor is sent to `href` instead. */
export type Visit = { readonly kind: "stay" } | { readonly kind: "leave"; readonly href: string };

const STAY: Visit = { kind: "stay" };

/** Whether the session belongs to an admin. */
export function isAdmin(session: Session | null): boolean {
  return session?.user.role === RoleSchema.enum.admin;
}

/**
 * `path` with the page to come back to in `?returnTo=`. An unsafe `returnTo` is left out, and so is the home page,
 * where everyone lands anyway.
 */
export function withReturnTo(path: string, returnTo: string | undefined): string {
  const kept = keptReturnTo(returnTo);
  if (kept === undefined) return path;

  return `${path}?${new URLSearchParams({ returnTo: kept }).toString()}`;
}

/** The page to come back to, as an address keeps it: `undefined` for an unsafe one, and for the home page. */
export function keptReturnTo(returnTo: string | undefined): string | undefined {
  const safe = safeReturnTo(returnTo);
  return safe === ADMIN_HOME ? undefined : safe;
}

/** What a code block of the showcase offers: its copy button, or sign-in first and then back to the same page. */
export type CopyAccess = { readonly kind: "copy" } | { readonly kind: "signIn"; readonly returnTo: string | undefined };

/**
 * Copying the showcase's code is for admins; the showcase itself stays open to everyone. Anyone else is offered sign-in,
 * coming back to `here` afterwards.
 */
export function copyCodeAccess(session: Session | null, here: string): CopyAccess {
  return isAdmin(session) ? { kind: "copy" } : { kind: "signIn", returnTo: keptReturnTo(here) };
}

/** Where to go once an admin is signed in: the page they came for, or the home page. */
export function pageAfterSignIn(returnTo: string | undefined): string {
  return safeReturnTo(returnTo) ?? ADMIN_HOME;
}

/**
 * Who may open an admin-only page at `href`: an admin. Anyone signed out goes to sign in, and comes back here after;
 * anyone signed in without the admin role is told that the account has no access.
 */
export function adminPageVisit(session: Session | null, href: string): AdminPageVisit {
  if (session === null) return { kind: "leave", href: withReturnTo(SIGN_IN_PATH, href) };
  if (!isAdmin(session)) return { kind: "leave", href: withReturnTo(NO_ACCESS_PATH, href) };

  return { kind: "stay", account: session };
}

/** A visit to an admin-only page: it is shown, for the admin `account`, or the visitor is sent to `href` instead. */
export type AdminPageVisit =
  | { readonly kind: "stay"; readonly account: Session }
  | { readonly kind: "leave"; readonly href: string };

/** A visit to the no-access page: it is shown for `account`, or the visitor is sent to `href` instead. */
export type NoAccessVisit =
  | { readonly kind: "stay"; readonly account: SessionUser }
  | { readonly kind: "leave"; readonly href: string };

/**
 * Who sees the no-access page: only someone signed in without the admin role. Anyone signed out goes to sign in, and an
 * admin, who has access after all, goes on to the page they came for.
 */
export function noAccessPageVisit(session: Session | null, returnTo: string | undefined): NoAccessVisit {
  if (session === null) return { kind: "leave", href: withReturnTo(SIGN_IN_PATH, returnTo) };
  if (isAdmin(session)) return { kind: "leave", href: pageAfterSignIn(returnTo) };

  return { kind: "stay", account: session.user };
}

/**
 * Who sees a page for signing in: anyone but an admin, who is signed in already and goes on to the page they came for.
 * Someone signed in without the admin role stays, to sign in with an admin account.
 */
export function signInPageVisit(session: Session | null, returnTo: string | undefined): Visit {
  return isAdmin(session) ? { kind: "leave", href: pageAfterSignIn(returnTo) } : STAY;
}
