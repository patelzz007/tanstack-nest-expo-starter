import { describe, expect, it } from "vite-plus/test";

import { createGridLifecycle, createMemoryGridWarnings, type GridLifecycleFeature } from "../../index";

/** A feature that records its setup and cleanup in `log`. */
function recorded(id: string, log: string[], withCleanup = true): GridLifecycleFeature {
  return {
    id,
    setup: (): (() => void) | undefined => {
      log.push(`setup ${id}`);
      return withCleanup ? (): void => void log.push(`cleanup ${id}`) : undefined;
    },
  };
}

describe("createGridLifecycle", () => {
  it("sets features up in order and cleans them up in reverse", () => {
    const log: string[] = [];
    const lifecycle = createGridLifecycle([recorded("a", log), { id: "plain" }, recorded("b", log)], createMemoryGridWarnings());
    lifecycle.mount();
    expect(lifecycle.mounted()).toBe(true);
    lifecycle.unmount();
    expect(lifecycle.mounted()).toBe(false);
    expect(log).toEqual(["setup a", "setup b", "cleanup b", "cleanup a"]);
  });

  it("is idempotent: a second mount or unmount does nothing", () => {
    const log: string[] = [];
    const lifecycle = createGridLifecycle([recorded("a", log), recorded("b", log, false)], createMemoryGridWarnings());
    lifecycle.mount();
    lifecycle.mount();
    lifecycle.unmount();
    lifecycle.unmount();
    expect(log).toEqual(["setup a", "setup b", "cleanup a"]);
  });

  it("can mount again after an unmount, as React's strict mode does", () => {
    const log: string[] = [];
    const lifecycle = createGridLifecycle([recorded("a", log)], createMemoryGridWarnings());
    lifecycle.mount();
    lifecycle.unmount();
    lifecycle.mount();
    expect(log).toEqual(["setup a", "cleanup a", "setup a"]);
  });

  it("warns when a setup or a cleanup throws, and goes on with the others", () => {
    const log: string[] = [];
    const warnings = createMemoryGridWarnings();
    const broken: GridLifecycleFeature = {
      id: "broken",
      setup: (): (() => void) => {
        throw new Error("no canvas");
      },
    };
    const leaky: GridLifecycleFeature = {
      id: "leaky",
      setup: (): (() => void) => (): void => {
        throw "still subscribed";
      },
    };
    const lifecycle = createGridLifecycle([broken, leaky, recorded("a", log)], warnings);
    lifecycle.mount();
    lifecycle.unmount();
    expect(log).toEqual(["setup a", "cleanup a"]);
    expect(warnings.list()).toEqual([
      { code: "feature-setup-failed", subject: "broken", message: 'The "broken" feature failed to set up: no canvas' },
      { code: "feature-setup-failed", subject: "leaky", message: 'The "leaky" feature failed to clean up: still subscribed' },
    ]);
  });
});
