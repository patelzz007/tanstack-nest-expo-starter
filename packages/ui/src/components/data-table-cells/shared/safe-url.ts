// ============================================
// data-table-cells/shared/safe-url.ts — which addresses a cell may link to or load
// ============================================
// Data in a cell is never trusted. A link may go only to http, https or mailto, or to a path on the same site; an image
// may load only from http, https or a same-site path. `javascript:`, `data:`, `vbscript:` and protocol-relative
// addresses (`//evil.example`, `/\evil.example`) are refused. The URL parser does the work, so the tricks it
// normalises (leading spaces, tabs inside the scheme, upper case) are caught too.

/** An address a cell may use: one on another site, or a path on this one. */
export type SafeUrl = { readonly kind: "external"; readonly href: string } | { readonly kind: "internal"; readonly href: string };

/** A base no real address shares: a path that resolves against it and keeps its origin is a same-site path. */
const SAME_SITE_BASE = "https://same-site.invalid";

/** The schemes a link may use. */
const LINK_PROTOCOLS: ReadonlySet<string> = new Set(["http:", "https:", "mailto:"]);

/** The schemes an image may load from. */
const IMAGE_PROTOCOLS: ReadonlySet<string> = new Set(["http:", "https:"]);

/** The longest address accepted. */
const MAX_URL_LENGTH = 2048;

/** `href` parsed against `base`, or `null` when it is not an address. */
function parse(href: string, base?: string): URL | null {
  try {
    return new URL(href, base);
  } catch {
    return null;
  }
}

/** `href` when it uses one of `protocols` or is a same-site path; otherwise `null`. */
function safeUrl(href: string, protocols: ReadonlySet<string>): SafeUrl | null {
  if (href.length > MAX_URL_LENGTH) {
    return null;
  }
  const absolute = parse(href);
  if (absolute !== null) {
    return protocols.has(absolute.protocol) ? { kind: "external", href: absolute.href } : null;
  }
  const relative = parse(href, SAME_SITE_BASE);
  if (relative === null || relative.origin !== SAME_SITE_BASE) {
    return null;
  }
  return { kind: "internal", href: `${relative.pathname}${relative.search}${relative.hash}` };
}

/** A link's address when it is safe to follow: http, https, mailto or a same-site path. */
export function safeLinkHref(href: string): SafeUrl | null {
  return safeUrl(href, LINK_PROTOCOLS);
}

/** An image's address when it is safe to load: http, https or a same-site path. */
export function safeImageSource(href: string): SafeUrl | null {
  return safeUrl(href, IMAGE_PROTOCOLS);
}
