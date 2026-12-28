/**
 * Anchors for `labels`, made unique within one component (`basic`, `basic-2`), so two features with the same label
 * still get their own link target.
 */
export function uniqueAnchors(labels: readonly string[], anchorOf: (label: string) => string): string[] {
  const seen = new Map<string, number>();
  return labels.map((label: string): string => {
    const base = anchorOf(label);
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return count === 1 ? base : `${base}-${String(count)}`;
  });
}
