/** A URL fragment for a label: "Diagnostics & Actions" → `diagnostics-actions`. */
export function anchorOf(label: string): string {
  return label
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-+|-+$/gu, "");
}

/** The anchor of one entry in the API reference (`api-code-block-copy-button`). */
export function apiAnchorOf(name: string): string {
  return `api-${anchorOf(name.replace(/([a-z0-9])([A-Z])/gu, "$1 $2"))}`;
}
