/** "3 features" / "1 feature". */
export function featureCountLabel(count: number): string {
  return count === 1 ? "1 feature" : `${String(count)} features`;
}
