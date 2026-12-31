// A command's id names it once, for history, retries and conflicts (ADR-0034). `crypto.randomUUID` exists only in a
// secure context (https or localhost), so a page served over plain http gets a counter with the time instead: unique
// within the page, which is what a grid's own commands need.

let fallbackCount = 0;

/** A new id for a grid command: a random UUID, or a time and counter where the browser has none. */
export function newGridCommandId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    fallbackCount += 1;
    return `grid-command-${String(Date.now())}-${String(fallbackCount)}`;
  }
}
