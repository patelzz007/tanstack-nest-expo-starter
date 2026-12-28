/**
 * Gives every element a size, which jsdom (with no layout) reports as zero and Recharts draws nothing into.
 * The charts measure `clientWidth` and `clientHeight`; their size holder and marks read the bounding box.
 */
export function stubElementSize(width: number, height: number): void {
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(width);
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(height);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, width, height));
}
