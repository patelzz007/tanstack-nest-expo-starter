import {
  BreadcrumbItemSchema,
  breadcrumbPageLabel,
  breadcrumbStatusSchema,
  createBreadcrumbContext,
  type BreadcrumbItem,
  type BreadcrumbStatus,
} from "@repo/ui/components/breadcrumb-context";
import { render, renderHook } from "@testing-library/react";
import { Settings } from "lucide-react";
import { act } from "react";
import * as React from "react";

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Test resolver: `/settings` resolves to a two-crumb trail, everything else is empty. */
function resolve(pathname: string): readonly BreadcrumbItem[] {
  if (pathname === "/settings") {
    return [
      { label: "Settings", href: "/settings", icon: Settings },
      { label: "General", icon: Settings },
    ];
  }
  return [];
}

const { provider: BreadcrumbProvider, useBreadcrumb } = createBreadcrumbContext(resolve);

/** Builds a renderHook wrapper bound to a pathname (fresh provider per test). */
function makeWrapper(pathname: string): ({ children }: { readonly children: React.ReactNode }) => React.JSX.Element {
  return function Wrapper({ children }: { readonly children: React.ReactNode }): React.JSX.Element {
    return <BreadcrumbProvider pathname={pathname}>{children}</BreadcrumbProvider>;
  };
}

describe("BreadcrumbContext", () => {
  it("resolves the route-derived trail for the pathname (status ready)", () => {
    const { result } = renderHook(() => useBreadcrumb(), { wrapper: makeWrapper("/settings") });

    expect(result.current.status.kind).toBe("ready");
    if (result.current.status.kind === "ready") {
      expect(result.current.status.items.map((item) => item.label)).toEqual(["Settings", "General"]);
      // The final crumb (current page) has no href.
      const lastItem = result.current.status.items[result.current.status.items.length - 1];
      expect(lastItem?.href).toBeUndefined();
    }
  });

  it("resolves to an empty ready trail on routes with no crumbs", () => {
    const { result } = renderHook(() => useBreadcrumb(), { wrapper: makeWrapper("/unknown") });

    expect(result.current.status).toEqual({ kind: "ready", items: [] });
  });

  it("overrides the trail with setItems and restores it with reset", () => {
    const { result } = renderHook(() => useBreadcrumb(), { wrapper: makeWrapper("/settings") });

    act(() => {
      result.current.setItems([{ label: "Custom", icon: Settings }]);
    });
    let items = result.current.status.kind === "ready" ? result.current.status.items : [];
    expect(items.map((item) => item.label)).toEqual(["Custom"]);

    act(() => {
      result.current.reset();
    });
    items = result.current.status.kind === "ready" ? result.current.status.items : [];
    expect(items.map((item) => item.label)).toEqual(["Settings", "General"]);
  });

  it("marks the trail as errored with setError", () => {
    const { result } = renderHook(() => useBreadcrumb(), { wrapper: makeWrapper("/settings") });

    act(() => {
      result.current.setError("Boom");
    });
    expect(result.current.status).toEqual({ kind: "error", message: "Boom" });
  });

  it("names the final crumb with setTailLabel and clears it with null", () => {
    const { result } = renderHook(() => useBreadcrumb(), { wrapper: makeWrapper("/settings") });

    act(() => {
      result.current.setTailLabel("  Jane Doe  ");
    });
    let items = result.current.status.kind === "ready" ? result.current.status.items : [];
    expect(items.map((item) => item.label)).toEqual(["Settings", "Jane Doe"]);

    act(() => {
      result.current.setTailLabel(null);
    });
    items = result.current.status.kind === "ready" ? result.current.status.items : [];
    expect(items.map((item) => item.label)).toEqual(["Settings", "General"]);
  });

  it("keeps a label a child page sets at its FIRST render (the provider's route resolution never overwrites it)", () => {
    function NamedPage(): React.JSX.Element {
      const { setTailLabel, status } = useBreadcrumb();
      React.useEffect(() => {
        setTailLabel("Jane Doe");
      }, [setTailLabel]);
      return <p>{status.kind === "ready" ? status.items.map((item) => item.label).join(" › ") : status.kind}</p>;
    }

    const { container } = render(
      <BreadcrumbProvider pathname="/settings">
        <NamedPage />
      </BreadcrumbProvider>,
    );

    expect(container.textContent).toBe("Settings › Jane Doe");
  });

  it("scopes labels and overrides to the pathname they were set on", () => {
    function Probe(): React.JSX.Element {
      const { status } = useBreadcrumb();
      return <p>{status.kind === "ready" ? status.items.map((item) => item.label).join(" › ") : status.kind}</p>;
    }
    function Labeller(): null {
      const { setTailLabel } = useBreadcrumb();
      React.useEffect(() => {
        setTailLabel("Jane Doe");
      }, [setTailLabel]);
      return null;
    }

    const { container, rerender } = render(
      <BreadcrumbProvider pathname="/settings">
        <Labeller />
        <Probe />
      </BreadcrumbProvider>,
    );
    expect(container.textContent).toBe("Settings › Jane Doe");

    // Navigating away without the page clearing its label: the label is
    // discarded with the page, so a later visit shows the route trail until
    // the page names it again from its current data.
    rerender(
      <BreadcrumbProvider pathname="/unknown">
        <Probe />
      </BreadcrumbProvider>,
    );
    expect(container.textContent).toBe("");
    rerender(
      <BreadcrumbProvider pathname="/settings">
        <Probe />
      </BreadcrumbProvider>,
    );
    expect(container.textContent).toBe("Settings › General");
  });

  it("discards a page's override when the pathname changes, so a later visit starts from the route trail", () => {
    function Probe(): React.JSX.Element {
      const { status } = useBreadcrumb();
      return <p>{status.kind === "ready" ? status.items.map((item) => item.label).join(" › ") : status.kind}</p>;
    }
    function Overrider(): null {
      const { setItems } = useBreadcrumb();
      React.useEffect((): void => {
        setItems([{ label: "Custom", icon: Settings }]);
      }, [setItems]);
      return null;
    }

    const { container, rerender } = render(
      <BreadcrumbProvider pathname="/settings">
        <Overrider />
        <Probe />
      </BreadcrumbProvider>,
    );
    expect(container.textContent).toBe("Custom");

    rerender(
      <BreadcrumbProvider pathname="/unknown">
        <Probe />
      </BreadcrumbProvider>,
    );
    rerender(
      <BreadcrumbProvider pathname="/settings">
        <Probe />
      </BreadcrumbProvider>,
    );
    expect(container.textContent).toBe("Settings › General");
  });

  it("does not let the previous page's cleanup clear the next page's label", () => {
    function Probe(): React.JSX.Element {
      const { status } = useBreadcrumb();
      return <p>{status.kind === "ready" ? status.items.map((item) => item.label).join(" › ") : status.kind}</p>;
    }
    function Labeller({ label }: { readonly label: string }): null {
      const { setTailLabel } = useBreadcrumb();
      React.useEffect((): (() => void) => {
        setTailLabel(label);
        return (): void => {
          setTailLabel(null);
        };
      }, [label, setTailLabel]);
      return null;
    }

    const { container, rerender } = render(
      <BreadcrumbProvider pathname="/settings">
        <Labeller key="old" label="Old page" />
        <Probe />
      </BreadcrumbProvider>,
    );
    expect(container.textContent).toBe("Settings › Old page");

    // The old page unmounts (cleanup clears with ITS pathname's setter) while the new page names itself.
    rerender(
      <BreadcrumbProvider pathname="/unknown">
        <Labeller key="new" label="New page" />
        <Probe />
      </BreadcrumbProvider>,
    );
    expect(container.textContent).toBe("New page");
  });

  it("does not let the previous page's reset clear the next page's trail", () => {
    function Probe(): React.JSX.Element {
      const { status } = useBreadcrumb();
      return <p>{status.kind === "ready" ? status.items.map((item) => item.label).join(" › ") : status.kind}</p>;
    }
    function Overrider({ label }: { readonly label: string }): null {
      const { setItems, reset } = useBreadcrumb();
      React.useEffect((): (() => void) => {
        setItems([{ label, icon: Settings }]);
        return reset;
      }, [label, reset, setItems]);
      return null;
    }

    const { container, rerender } = render(
      <BreadcrumbProvider pathname="/settings">
        <Overrider key="old" label="Old trail" />
        <Probe />
      </BreadcrumbProvider>,
    );
    expect(container.textContent).toBe("Old trail");

    // The old page's cleanup resets with ITS pathname while the new page sets its own trail.
    rerender(
      <BreadcrumbProvider pathname="/unknown">
        <Overrider key="new" label="New trail" />
        <Probe />
      </BreadcrumbProvider>,
    );
    expect(container.textContent).toBe("New trail");
  });

  it("names the current page from the final crumb, and nothing until the trail is ready", () => {
    expect(
      breadcrumbPageLabel({
        kind: "ready",
        items: [
          { label: "Settings", icon: Settings },
          { label: "General", icon: Settings },
        ],
      }),
    ).toBe("General");
    expect(breadcrumbPageLabel({ kind: "ready", items: [] })).toBeNull();
    expect(breadcrumbPageLabel({ kind: "loading" })).toBeNull();
  });

  it("throws for a reader outside a BreadcrumbProvider", () => {
    expect((): void => {
      renderHook(useBreadcrumb);
    }).toThrow("useBreadcrumb must be used within a BreadcrumbProvider");
  });

  it("delivers malformed items as an error status instead of rendering them", () => {
    const { result } = renderHook(() => useBreadcrumb(), { wrapper: makeWrapper("/settings") });

    act(() => {
      // An empty label type-checks but fails the item schema (`min(1)`) — the boundary still validates.
      result.current.setItems([{ label: "", icon: Settings }]);
    });
    expect(result.current.status).toEqual({ kind: "error", message: "Could not load the breadcrumb trail" });
  });

  it("subscribe delivers the current status immediately and returns an unsubscribe", () => {
    const { result } = renderHook(() => useBreadcrumb(), { wrapper: makeWrapper("/settings") });

    const listener = vi.fn();
    const unsubscribe = result.current.subscribe(listener);

    // Immediate delivery with the CURRENT status (shell chrome can diff without another read).
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(result.current.status);

    act(() => {
      result.current.setItems([{ label: "X", icon: Settings }]);
    });
    expect(listener).toHaveBeenCalledTimes(2);

    // Unsubscribing stops delivery — listeners never accumulate.
    unsubscribe();
    act(() => {
      result.current.setItems([{ label: "Y", icon: Settings }]);
    });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("notifies listeners on route-driven resolution", () => {
    const listener = vi.fn();
    const Probe = (): null => {
      const { subscribe } = useBreadcrumb();
      // `listener` is a stable per-test mock — it is not a reactive dependency,
      // so the compiler lint wants it out of the dep array.
      React.useEffect(() => subscribe(listener), [subscribe]);
      return null;
    };

    const { rerender } = render(
      <BreadcrumbProvider pathname="/settings">
        <Probe />
      </BreadcrumbProvider>,
    );
    // subscribe delivers the current status immediately, then the provider's
    // initial route resolution notifies again (children effects run before
    // parent effects, so the subscribe lands first).
    expect(listener).toHaveBeenCalledTimes(2);

    // Same provider instance, new pathname → re-resolve + notify.
    rerender(
      <BreadcrumbProvider pathname="/">
        <Probe />
      </BreadcrumbProvider>,
    );
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it("exports zod schemas for items and the status union", () => {
    // Item: a missing icon must fail at parse, not render.
    expect(BreadcrumbItemSchema.safeParse({ label: "Bad" }).success).toBe(false);
    expect(BreadcrumbItemSchema.safeParse({ label: "Good", icon: Settings }).success).toBe(true);

    // Status: discriminated union by kind.
    const ready: BreadcrumbStatus = { kind: "ready", items: [{ label: "A", icon: Settings }] };
    expect(breadcrumbStatusSchema.parse(ready).kind).toBe("ready");
    expect(breadcrumbStatusSchema.parse({ kind: "loading" }).kind).toBe("loading");
    expect(breadcrumbStatusSchema.safeParse({ kind: "bogus" }).success).toBe(false);
  });
});

describe("BreadcrumbProvider labels", () => {
  it("words a malformed trail's error status from the labels prop", () => {
    const labels = { errorMessage: "Brotkrumen konnten nicht geladen werden" };
    const { result } = renderHook(() => useBreadcrumb(), {
      wrapper: ({ children }: { readonly children: React.ReactNode }): React.JSX.Element => (
        <BreadcrumbProvider pathname="/settings" labels={labels}>
          {children}
        </BreadcrumbProvider>
      ),
    });

    act(() => {
      result.current.setItems([{ label: "", icon: Settings }]);
    });
    expect(result.current.status).toEqual({ kind: "error", message: labels.errorMessage });
  });

  it("takes a resolver per mount, and names a page with no route trail", () => {
    const { result } = renderHook(() => useBreadcrumb(), {
      wrapper: ({ children }: { readonly children: React.ReactNode }): React.JSX.Element => (
        <BreadcrumbProvider pathname="/unknown" resolve={() => []}>
          {children}
        </BreadcrumbProvider>
      ),
    });

    act(() => {
      result.current.setTailLabel("Jane Doe");
    });
    expect(breadcrumbPageLabel(result.current.status)).toBe("Jane Doe");
  });
});
