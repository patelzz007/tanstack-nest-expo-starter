// @vitest-environment node
// On the server (no window) a table's preferences are neither read nor written: the browser render loads them.
import { createLocalStorageDataTableStorage } from "@repo/ui/lib/table/storage";

describe("createLocalStorageDataTableStorage on the server", () => {
  it("reads nothing and writes nothing without a browser", () => {
    const storage = createLocalStorageDataTableStorage();

    expect((): void => {
      storage.write("users", { pageSize: 20 });
    }).not.toThrow();
    expect(storage.read("users")).toBeNull();
  });
});
