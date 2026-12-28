/**
 * Whether this code runs where there is a `window`: a browser, or a test DOM. `false` in a server render.
 * Read it when the answer is needed, not once at import, so a test can remove the window.
 */
export function isBrowserRuntime(): boolean {
  return globalThis.window !== undefined;
}
