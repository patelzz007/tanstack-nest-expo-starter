// Pasted text as lines of cells (#51, D21): the import preview reads what a person pasted on the server, so what will
// import is the API's answer. Quoted cells may hold the delimiter, a line break or a doubled quote; lines end with LF or
// CRLF; the delimiter is the comma, semicolon or tab the first line uses most. Lines with nothing in them are left out.

/** The delimiters a pasted text may use, the first winning a tie. */
const DELIMITERS: readonly string[] = [",", ";", "\t"];

/** The delimiter of `text`: the one its first line uses most outside quotes, or a comma when it uses none. */
export function delimiterOf(text: string): string {
  const counts = new Map<string, number>();
  let quoted = false;
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    else if (!quoted && (char === "\n" || char === "\r")) break;
    else if (!quoted && DELIMITERS.includes(char)) counts.set(char, (counts.get(char) ?? 0) + 1);
  }
  return DELIMITERS.reduce(
    (best: string, next: string): string => ((counts.get(next) ?? 0) > (counts.get(best) ?? 0) ? next : best),
    ",",
  );
}

/** The lines of `text`, each as its cells, the quotes of a quoted cell taken off; a line of blank cells is left out. */
export function pastedLines(text: string): string[][] {
  const delimiter = delimiterOf(text);
  const lines: string[][] = [];
  let cells: string[] = [];
  let cell = "";
  // In a quoted cell; a quote read in one, which closes it unless a second quote follows; a CR, whose LF is skipped.
  let quoted = false;
  let closing = false;
  let afterReturn = false;
  for (const char of text) {
    const lineFeedOfReturn = afterReturn && char === "\n";
    afterReturn = false;
    if (lineFeedOfReturn) continue;
    if (closing) {
      closing = false;
      if (char === '"') {
        cell += char;
        continue;
      }
      quoted = false;
    } else if (quoted) {
      if (char === '"') closing = true;
      else cell += char;
      continue;
    }
    if (char === '"' && cell === "") quoted = true;
    else if (char === delimiter) {
      cells.push(cell);
      cell = "";
    } else if (char === "\r" || char === "\n") {
      afterReturn = char === "\r";
      cells.push(cell);
      lines.push(cells);
      cells = [];
      cell = "";
    } else cell += char;
  }
  cells.push(cell);
  lines.push(cells);
  return lines.filter((line: readonly string[]): boolean => line.some((value: string): boolean => value.trim() !== ""));
}
