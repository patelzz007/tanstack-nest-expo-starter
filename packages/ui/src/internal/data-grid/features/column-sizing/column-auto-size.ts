// Auto-size (spec §5.4 "column auto-sizing"): a column's natural width, read from the header and the cells the table
// has rendered for it (`[data-column-id]`). Each cell's content is copied into an invisible box inside the cell that
// is as wide as its content and does not wrap, so it is measured in the cell's own font; the cell's inline padding is
// added. Every box is placed before the first width is read and removed after the last, so the browser lays the table
// out once. Only the rows on screen are measured: a windowed table sizes to what it shows.

/** Room for the cell's border and sub-pixel rounding, so the measured text is not cut short. */
export const GRID_AUTO_SIZE_SLACK_PX = 2;

/** A length in pixels from a computed style, or 0 when it is not one. */
function pixels(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** The table's cells (header and body) of each column, by column id. */
function cellsByColumn(table: HTMLElement, columnIds: readonly string[]): ReadonlyMap<string, readonly HTMLElement[]> {
  const wanted = new Set(columnIds);
  const cells = new Map<string, HTMLElement[]>();
  for (const cell of table.querySelectorAll<HTMLElement>("th[data-column-id], td[data-column-id]")) {
    // The selector only matches cells that have the attribute.
    const id = String(cell.dataset.columnId);
    if (wanted.has(id)) cells.set(id, [...(cells.get(id) ?? []), cell]);
  }
  return cells;
}

/** An invisible copy of a cell's content that takes its natural width. */
function measuringBox(cell: HTMLElement): HTMLElement {
  const box = cell.ownerDocument.createElement("div");
  box.setAttribute("aria-hidden", "true");
  box.dataset.slot = "data-table-measure";
  box.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;width:max-content;white-space:nowrap;";
  for (const child of cell.childNodes) box.append(child.cloneNode(true));
  return box;
}

/**
 * The natural width of each column, by id: the widest of its rendered cells' contents plus their inline padding.
 * A column with no cell in `table` is left out.
 */
export function measureGridColumnWidths(table: HTMLElement, columnIds: readonly string[]): ReadonlyMap<string, number> {
  const placed = [...cellsByColumn(table, columnIds)].map(([id, cells]) => ({
    id,
    boxes: cells.map((cell: HTMLElement) => {
      const box = measuringBox(cell);
      cell.append(box);
      return { cell, box };
    }),
  }));
  const widths = new Map(
    placed.map(({ id, boxes }): readonly [string, number] => [
      id,
      Math.ceil(
        Math.max(
          ...boxes.map(({ cell, box }): number => {
            const style = cell.ownerDocument.defaultView?.getComputedStyle(cell);
            const padding = pixels(style?.paddingLeft ?? "") + pixels(style?.paddingRight ?? "");
            return Math.max(box.scrollWidth, box.getBoundingClientRect().width) + padding;
          }),
        ),
      ) + GRID_AUTO_SIZE_SLACK_PX,
    ]),
  );
  for (const { boxes } of placed) for (const { box } of boxes) box.remove();
  return widths;
}
