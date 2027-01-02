import { describe, expect, it } from "vite-plus/test";

import { createGridEventBus, type GridCoreEvent } from "../../index";

describe("createGridEventBus", () => {
  it("delivers an event to the listeners of its type only, in the order they subscribed", () => {
    const bus = createGridEventBus<GridCoreEvent>();
    const seen: string[] = [];
    bus.on("state-change", (event) => seen.push(`first ${event.slice}`));
    bus.on("state-change", (event) => seen.push(`second ${event.source}`));
    bus.on("feature-setup", (event) => seen.push(`setup ${event.featureId}`));
    bus.emit({ type: "state-change", slice: "sorting", source: "user" });
    expect(seen).toEqual(["first sorting", "second user"]);
  });

  it("stops delivering once a listener unsubscribes, and counts listeners", () => {
    const bus = createGridEventBus<GridCoreEvent>();
    const seen: string[] = [];
    const off = bus.on("feature-cleanup", (event) => seen.push(event.featureId));
    expect(bus.listenerCount()).toBe(1);
    bus.emit({ type: "feature-cleanup", featureId: "a" });
    off();
    off();
    bus.emit({ type: "feature-cleanup", featureId: "b" });
    expect(seen).toEqual(["a"]);
    expect(bus.listenerCount()).toBe(0);
  });

  it("drops every listener on clear", () => {
    const bus = createGridEventBus<GridCoreEvent>();
    bus.on("warning", () => undefined);
    bus.on("state-change", () => undefined);
    bus.clear();
    expect(bus.listenerCount()).toBe(0);
  });

  it("lets a listener unsubscribe while the event is being delivered", () => {
    const bus = createGridEventBus<GridCoreEvent>();
    const seen: string[] = [];
    const off = bus.on("feature-setup", () => {
      seen.push("once");
      off();
    });
    bus.on("feature-setup", () => seen.push("always"));
    bus.emit({ type: "feature-setup", featureId: "a" });
    bus.emit({ type: "feature-setup", featureId: "a" });
    expect(seen).toEqual(["once", "always", "always"]);
  });
});
