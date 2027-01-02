// Spec §13.5 "Memory behaviour must be benchmarked under repeated mount/unmount": a DataTable mounted and unmounted
// many times leaves no window or document listener, no observer and no event-bus subscription behind, and its features'
// lifecycle runs each setup's cleanup. The DataTable has no virtualiser yet (Phase 4); the observer count is the check
// that will catch one that is not disconnected.

import { createMemoryGridWarnings, type GridCoreEvent, type GridEventBus } from "@repo/ui-kit-logic";
import { type DataTableColumnDef, type DataTableFeature } from "@repo/ui/components/data-table";
import { render } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { ServedDataTable } from "../../../../test/served-data-table";

interface Invoice {
  readonly id: string;
  readonly amount: number;
}

const invoices: readonly Invoice[] = Array.from({ length: 50 }, (_, index: number): Invoice => ({
  id: `i${String(index)}`,
  amount: index,
}));
const columns: readonly DataTableColumnDef<Invoice>[] = [{ accessorKey: "amount", header: "Amount" }];
const CYCLES = 200;

/** The invoice's id. */
const idOf = (invoice: Invoice): string => invoice.id;

/** The observers that observe something and were not disconnected, across every ResizeObserver and IntersectionObserver. */
const liveObservers = new Set<TrackingObserver>();

/** An observer stub that knows whether it is still observing. */
class TrackingObserver {
  /** Starts observing: it is live until it is disconnected. */
  public observe(): void {
    liveObservers.add(this);
  }
  /** Stops one observation; the observer stays live until it is disconnected. */
  public unobserve(): void {}
  /** Stops every observation. */
  public disconnect(): void {
    liveObservers.delete(this);
  }
  /** No records: nothing is ever observed in jsdom. */
  public takeRecords(): object[] {
    return [];
  }
}

/** What a mount and unmount loop left behind. */
interface Residue {
  readonly windowListeners: number;
  readonly documentListeners: number;
  readonly observers: number;
  readonly setups: number;
  readonly cleanups: number;
  readonly busListeners: number;
}

/**
 * A feature that does what a real one does on mount: a window listener, an observer and an event subscription, each
 * undone by its cleanup. `buses` collects the event bus of every grid it was set up in.
 */
function lifecycleFeature(counts: { setups: number; cleanups: number }, buses: GridEventBus<GridCoreEvent>[]): DataTableFeature {
  return {
    id: "lifecycle-probe",
    requires: [],
    tableFeatures: {},
    setup: ({ events }): (() => void) => {
      counts.setups += 1;
      buses.push(events);
      const onResize = (): void => {};
      window.addEventListener("resize", onResize);
      const observer = new ResizeObserver((): void => {});
      observer.observe(document.body);
      const off = events.on("state-change", (): void => {});
      return (): void => {
        counts.cleanups += 1;
        window.removeEventListener("resize", onResize);
        observer.disconnect();
        off();
      };
    },
  };
}

/** Listeners added minus listeners removed on `target` while `run` runs. */
function netListeners(target: Window | Document, run: () => void): number {
  const added = vi.spyOn(target, "addEventListener");
  const removed = vi.spyOn(target, "removeEventListener");
  run();
  const net = added.mock.calls.length - removed.mock.calls.length;
  added.mockRestore();
  removed.mockRestore();
  return net;
}

/** Mounts and unmounts the table `CYCLES` times, in strict mode or not, and reports what is left. */
function cycle(strict: boolean): Residue {
  const counts = { setups: 0, cleanups: 0 };
  const buses: GridEventBus<GridCoreEvent>[] = [];
  const features = [lifecycleFeature(counts, buses)];
  const warnings = createMemoryGridWarnings();
  const table = (
    <ServedDataTable
      rows={invoices}
      columns={columns}
      getRowId={idOf}
      aria-label="Invoices"
      features={features}
      warnings={warnings}
    />
  );
  const element = strict ? <React.StrictMode>{table}</React.StrictMode> : table;
  // One mount first, outside the count: React adds its root listeners to the document once, for its whole life.
  render(element).unmount();
  let documentListeners = 0;
  const windowListeners = netListeners(window, (): void => {
    documentListeners = netListeners(document, (): void => {
      for (let round = 0; round < CYCLES; round += 1) {
        const mounted = render(element);
        expect(counts.setups - counts.cleanups).toBe(1);
        mounted.unmount();
      }
    });
  });
  return {
    windowListeners,
    documentListeners,
    observers: liveObservers.size,
    setups: counts.setups,
    cleanups: counts.cleanups,
    busListeners: buses.reduce((total: number, bus: GridEventBus<GridCoreEvent>): number => total + bus.listenerCount(), 0),
  };
}

describe("DataTable mounted and unmounted many times (spec §13.5)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    liveObservers.clear();
  });

  it.each([
    ["once per mount", false],
    ["in strict mode, which mounts, unmounts and mounts again", true],
  ])("leaves no listener, observer or subscription behind, %s", (_name, strict) => {
    vi.stubGlobal("ResizeObserver", TrackingObserver);
    vi.stubGlobal("IntersectionObserver", TrackingObserver);

    const residue = cycle(strict);

    expect(residue).toMatchObject({ windowListeners: 0, documentListeners: 0, observers: 0, busListeners: 0 });
    expect(residue.cleanups).toBe(residue.setups);
    // Every mount set the feature up at least once, and strict mode's extra mount was cleaned up too.
    expect(residue.setups).toBeGreaterThanOrEqual(CYCLES + 1);
  });

  it("would see a feature that forgets its cleanup", () => {
    vi.stubGlobal("ResizeObserver", TrackingObserver);
    const leaky: DataTableFeature = {
      id: "leaky",
      requires: [],
      tableFeatures: {},
      setup: (): undefined => {
        window.addEventListener("resize", (): void => {});
        new ResizeObserver((): void => {}).observe(document.body);
        return undefined;
      },
    };
    const element = (
      <ServedDataTable rows={invoices} columns={columns} getRowId={idOf} aria-label="Invoices" features={[leaky]} />
    );

    const leaked = netListeners(window, (): void => {
      for (let round = 0; round < 3; round += 1) render(element).unmount();
    });

    expect(leaked).toBe(3);
    expect(liveObservers.size).toBe(3);
  });
});
