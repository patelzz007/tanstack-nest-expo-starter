import { assignRef, mergeRefs } from "@repo/ui/lib/core/merge-refs";
import { createRef, type RefObject } from "react";

describe("mergeRefs", () => {
  it("gives the node to callback and object refs, and skips missing ones", () => {
    const callback = vi.fn<(node: HTMLDivElement | null) => void>();
    const object: RefObject<HTMLDivElement | null> = createRef<HTMLDivElement>();
    const node = document.createElement("div");

    mergeRefs<HTMLDivElement>(callback, object, undefined, null)(node);

    expect(callback).toHaveBeenCalledWith(node);
    expect(object.current).toBe(node);
  });

  it("clears a ref with null", () => {
    const object: RefObject<HTMLDivElement | null> = { current: document.createElement("div") };
    assignRef(object, null);
    expect(object.current).toBeNull();
  });
});
