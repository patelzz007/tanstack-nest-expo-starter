import { Sidebar, SidebarProvider } from "@repo/ui/components/sidebar";
import { readSidebarCookie } from "@repo/ui/lib/sidebar/storage";
import { act } from "@testing-library/react";
import type * as React from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

function app(defaultOpen?: boolean): React.JSX.Element {
  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      <Sidebar collapsible="icon">Menu</Sidebar>
    </SidebarProvider>
  );
}

const state = (host: HTMLElement): string | null | undefined =>
  host.querySelector("[data-slot=sidebar][data-state]")?.getAttribute("data-state");

afterEach((): void => {
  document.cookie = "sidebar_state=; max-age=0; path=/";
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe("a sidebar people left collapsed", () => {
  it("hydrates what the server rendered without a mismatch, then collapses", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    host.innerHTML = renderToString(app());
    document.cookie = "sidebar_state=false; path=/";
    const errors = vi.spyOn(console, "error").mockImplementation((): void => undefined);
    const recovered = vi.fn();

    expect(state(host)).toBe("expanded");
    const root = await act(async () => hydrateRoot(host, app(), { onRecoverableError: recovered }));

    expect(state(host)).toBe("collapsed");
    expect(recovered).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
    act((): void => root.unmount());
  });

  it("is rendered collapsed by a server that passes on what the request's cookie holds", () => {
    const fromRequest = readSidebarCookie("theme=dark; sidebar_state=false") ?? undefined;
    const host = document.createElement("div");
    host.innerHTML = renderToString(app(fromRequest));

    expect(state(host)).toBe("collapsed");
  });

  it("reads nothing from a header without the cookie, or with another value in it", () => {
    expect(readSidebarCookie("theme=dark")).toBeNull();
    expect(readSidebarCookie("sidebar_state=maybe")).toBeNull();
    expect(readSidebarCookie("panel=true", "panel")).toBe(true);
  });
});
