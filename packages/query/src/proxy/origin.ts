/** What a browser says about a request that one of our own pages made, or that the user made by hand. */
const OWN_FETCH_SITES: ReadonlySet<string> = new Set(["same-origin", "none"]);

/**
 * Whether a request that changes something may pass: it comes from our own pages, or not from a browser at all. A page
 * of another site can make a visitor's browser send such a request, with the visitor's cookies.
 *
 * Behind a reverse proxy this server does not know its own public address, so the request's URL is of no use:
 * - `Sec-Fetch-Site` is the browser's own verdict on the address the visitor sees. Pages cannot set it. Browsers send
 *   it only over HTTPS and to localhost.
 * - Without it, `Origin` must be an address we were told is ours, or the host the browser asked for. Caddy passes that
 *   `Host` on by itself, nginx only with `proxy_set_header Host $host`.
 * - A browser sends `Origin` with every change, so a request with neither is from another program, which has no
 *   visitor's cookies to abuse.
 */
export function isTrustedSource(headers: Headers, publicOrigin: string): boolean {
  const fetchSite = headers.get("sec-fetch-site");
  if (fetchSite !== null) return OWN_FETCH_SITES.has(fetchSite);

  const origin = headers.get("origin");
  if (origin === null || origin === publicOrigin) return true;
  // A page without an address of its own, such as a sandboxed frame, sends the word "null".
  return URL.canParse(origin) && new URL(origin).host === headers.get("host");
}
