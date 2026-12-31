// Where the auth and account screens live, and where a person goes after signing in. The paths are the web's, plus the
// phone's unlock screen, so that a link such as mobile://auth/login opens the same screen (D7).
//
// Every path is typed. The fixed ones keep their literal types, so Expo Router's typed routes check each one against
// the files under src/app. A path that comes from outside, such as a link's `returnTo`, only becomes an `AppPath` after
// `isAppPath` has matched it to one of `APP_SCREENS`. This layer imports no router: the routes and screens hand these
// types to Expo Router, and the typecheck there holds `APP_SCREENS` to the route files.
import { safeReturnTo } from "@repo/auth";

/** Keeps the literal type of each entry of a list, with no `as const`. */
function literals<const TEntries extends readonly `/${string}`[]>(entries: TEntries): TEntries {
  return entries;
}

/**
 * The app's screens, one per route file under src/app, in Expo Router's notation: `[slug]` stands for one segment of the
 * path. A test holds this list to the files, and the typecheck holds `AppPath` to the routes Expo Router generates.
 */
export const APP_SCREENS = literals([
  "/",
  "/account",
  "/account/passkeys",
  "/account/password",
  "/account/two-factor",
  "/auth",
  "/auth/2fa",
  "/auth/forgot-password",
  "/auth/login",
  "/auth/magic-link",
  "/auth/register",
  "/auth/reset-password",
  "/auth/unlock",
  "/auth/verify-email",
  "/showcase",
  "/showcase/[slug]",
  "/showcase/[slug]/docs",
  "/todos",
  "/todos/[id]",
]);

/** One of `APP_SCREENS`, as written in the list. */
type AppScreen = (typeof APP_SCREENS)[number];

/** A screen's pattern as the paths that open it: each `[segment]` becomes any text. */
type PathOf<TScreen extends string> = TScreen extends `${infer THead}[${string}]${infer TRest}`
  ? `${THead}${string}${PathOf<TRest>}`
  : TScreen;

/** A path of one of the app's screens, with the query and the hash it may carry. */
export type AppPath = `${PathOf<AppScreen>}${"" | `?${string}` | `#${string}`}`;

/** A segment of a path: anything but a slash, a query or a hash. */
const SEGMENT = "[^/?#]+";

/** Each screen as a pattern that matches its paths, without their query or hash. */
const SCREEN_PATTERNS: readonly RegExp[] = APP_SCREENS.map(
  (screen: AppScreen): RegExp => new RegExp(`^${screen.replaceAll(/\[[^\]]+\]/g, SEGMENT)}$`),
);

/** Whether `path` opens one of the app's screens. Its query and hash, if any, are left out of the match. */
export function isAppPath(path: string): path is AppPath {
  const pathname = path.replace(/[?#].*$/s, "");
  return SCREEN_PATTERNS.some((pattern: RegExp): boolean => pattern.test(pathname));
}

/** The app's home, where a person goes after signing in when no page asked for it. */
export const HOME_PATH = "/";

/** The screens under /auth. All but `unlock` are for a person who is not signed in. */
export const AUTH_PATHS = {
  login: "/auth/login",
  register: "/auth/register",
  forgotPassword: "/auth/forgot-password",
  resetPassword: "/auth/reset-password",
  verifyEmail: "/auth/verify-email",
  magicLink: "/auth/magic-link",
  twoFactor: "/auth/2fa",
  /** Asks a signed-in person for their fingerprint or face before the account screens. */
  unlock: "/auth/unlock",
} satisfies Record<string, AppScreen>;

/** One of the screens under /auth. */
export type AuthPath = (typeof AUTH_PATHS)[keyof typeof AUTH_PATHS];

/** The account screens, which need a session. */
export const ACCOUNT_PATHS = {
  profile: "/account",
  password: "/account/password",
  twoFactor: "/account/two-factor",
  passkeys: "/account/passkeys",
} satisfies Record<string, AppScreen>;

/**
 * Where to go once signed in: `returnTo` when it is a safe path (`ReturnToSchema` refuses other sites, schemes and the
 * auth screens themselves) of one of the app's screens, and the home otherwise. A `returnTo` comes from a link that
 * anyone can write, so it is never used unchecked, and one that names no screen would open Expo Router's "not found".
 */
export function returnToOrHome(returnTo: string | undefined): AppPath {
  const safe = safeReturnTo(returnTo);
  return safe !== undefined && isAppPath(safe) ? safe : HOME_PATH;
}

/** A screen to open, with the page to come back to afterwards. */
export interface ReturnToTarget {
  readonly pathname: typeof AUTH_PATHS.login | typeof AUTH_PATHS.unlock;
  readonly params: { readonly returnTo: AppPath };
}

/** The sign-in screen, set to come back to `pathname`, the protected screen that sent the person there. */
export function signInFor(pathname: string): ReturnToTarget {
  return { pathname: AUTH_PATHS.login, params: { returnTo: returnToOrHome(pathname) } };
}

/** The unlock screen, set to come back to `pathname` once the fingerprint or face matched. */
export function unlockFor(pathname: string): ReturnToTarget {
  return { pathname: AUTH_PATHS.unlock, params: { returnTo: returnToOrHome(pathname) } };
}
