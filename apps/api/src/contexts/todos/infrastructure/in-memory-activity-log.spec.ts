import { InMemoryActivityLog, MAX_ACTIVITIES } from "./in-memory-activity-log.js";

/** Writes an entry for the todo. */
const recordOne = (log: InMemoryActivityLog, at = 5): void =>
  log.record({ action: "updated", at, todo: { id: "a", title: "A", done: true }, previous: { title: "A", done: false } });

/** The numbers of every entry, page by page, the newest first. */
function readAllIds(log: InMemoryActivityLog): number[] {
  const ids: number[] = [];
  let cursor: string | null | undefined;
  do {
    const { data, meta } = log.page({ limit: 100, ...(cursor ? { cursor } : {}) });
    ids.push(...data.map(({ id }) => id));
    cursor = meta.nextCursor;
  } while (cursor !== null);
  return ids;
}

describe("InMemoryActivityLog", () => {
  it("numbers the entries and reads them back, the newest first", () => {
    const log = new InMemoryActivityLog();
    recordOne(log, 1);
    log.record({ action: "reset", at: 2, todo: null, previous: null });

    expect(log.page({ limit: 9 })).toEqual({
      data: [
        { id: 2, action: "reset", at: 2, todo: null, previous: null },
        { id: 1, action: "updated", at: 1, todo: { id: "a", title: "A", done: true }, previous: { title: "A", done: false } },
      ],
      meta: { nextCursor: null, limit: 9 },
    });
  });

  it("forgets the oldest entries when it is full, and reads on where it was", () => {
    const log = new InMemoryActivityLog();
    for (let count = 0; count < MAX_ACTIVITIES; count += 1) recordOne(log);
    const first = log.page({ limit: 2 });
    for (let count = 0; count < 3; count += 1) recordOne(log);

    const next = log.page({ limit: 2, cursor: first.meta.nextCursor ?? "" });
    expect(next.data.map(({ id }) => id)).toEqual([MAX_ACTIVITIES - 2, MAX_ACTIVITIES - 3]);

    const ids = readAllIds(log);
    expect(ids).toHaveLength(MAX_ACTIVITIES);
    expect(ids.at(0)).toBe(MAX_ACTIVITIES + 3);
    expect(ids.at(-1)).toBe(4);
  });
});
