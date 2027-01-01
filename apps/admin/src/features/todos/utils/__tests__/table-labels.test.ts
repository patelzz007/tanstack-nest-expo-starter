import { describe, expect, it } from "vite-plus/test";

import { describeRange, describeSelected } from "../table-labels";

describe("the words of the table", () => {
  it("say which todos the page shows, of how many", () => {
    expect(describeRange(11, 20, 42)).toBe("11 to 20 of 42 todos");
    expect(describeRange(1, 10, null)).toBe("1 to 10 of all todos");
  });

  it("say how many todos are selected", () => {
    expect(describeSelected(1)).toBe("1 row selected");
    expect(describeSelected(3)).toBe("3 rows selected");
    expect(describeSelected(null)).toBe("All matching rows selected");
  });
});
