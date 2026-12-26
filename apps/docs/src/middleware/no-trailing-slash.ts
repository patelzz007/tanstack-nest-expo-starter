import { trimTrailingSlash } from 'hono/trailing-slash';

// Prerendered pages are served before middleware in production, so this does
// not redirect their URLs: https://waku.gg/guides/redirect-maps
/** Redirects `/page/` to `/page`, so that each page has one address. */
export default (): ReturnType<typeof trimTrailingSlash> =>
  trimTrailingSlash({ alwaysRedirect: true });
