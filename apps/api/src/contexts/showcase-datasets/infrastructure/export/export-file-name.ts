// The name an exported file is saved under: the title in safe ASCII (a header holds nothing else), with the format's
// extension.

/** What a file name keeps of a title: letters, digits, spaces, dots, dashes and underscores of ASCII. */
const UNSAFE = /[^A-Za-z0-9 ._-]+/gu;
/** Runs of spaces, and dots at the start, which hide a file. */
const SPACES = /\s+/gu;
const LEADING_DOTS = /^\.+/u;
/** The longest name kept, before the extension. */
const MAX_STEM_LENGTH = 100;

/** `title` as a file name with `extension`; `export` when nothing of it is left. */
export function exportFileName(title: string, extension: string): string {
  const stem = title.replace(UNSAFE, " ").replace(SPACES, " ").trim().replace(LEADING_DOTS, "").slice(0, MAX_STEM_LENGTH).trim();
  return `${stem === "" ? "export" : stem}.${extension}`;
}
