// The file table's name order: folders ahead of files, then numbers read as numbers.
import { describe, expect, it } from "vite-plus/test";

import { compareByName, type FileItem } from "@/features/showcase/examples/file-type/file-type-6";

describe("file table order", () => {
  it("puts a folder ahead of a file either way round, and orders episode 2 before episode 12", () => {
    const shared = { id: "a", modifiedAtEpochMs: 0, owner: "Ava" };
    const folder: FileItem = { ...shared, kind: "folder", name: "Zeta", items: 1 };
    const second: FileItem = { ...shared, kind: "file", name: "episode 2", size: 1 };
    const twelfth: FileItem = { ...shared, kind: "file", name: "episode 12", size: 1 };

    expect([compareByName(folder, second), compareByName(second, folder)]).toEqual([-1, 1]);
    expect(compareByName(second, twelfth)).toBeLessThan(0);
  });
});
