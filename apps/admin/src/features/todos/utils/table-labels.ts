// The todos table's words that depend on a count: about todos, where the grid's own speak of rows.

/** Which todos the page shows, of how many: "11 to 20 of 42 todos". The API counts them, so the total is known. */
export function describeRange(from: number, to: number, total: number | null): string {
  return `${from} to ${to} of ${total ?? "all"} todos`;
}

/** How many todos the bulk bar acts on: "2 rows selected", or every one that matches when they are not counted. */
export function describeSelected(count: number | null): string {
  if (count === null) return "All matching rows selected";
  return `${count} ${count === 1 ? "row" : "rows"} selected`;
}
