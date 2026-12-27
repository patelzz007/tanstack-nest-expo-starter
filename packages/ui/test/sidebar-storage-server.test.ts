// @vitest-environment node
// On the server there is no cookie jar to read or write: the sidebar's open state is read on the client.
import { createCookieSidebarStorage } from "@repo/ui/lib/sidebar/storage";

describe("createCookieSidebarStorage on the server", () => {
  it("reads nothing and writes nothing without a document", () => {
    const storage = createCookieSidebarStorage();

    expect((): void => {
      storage.write(true);
    }).not.toThrow();
    expect(storage.read()).toBeNull();
  });
});
