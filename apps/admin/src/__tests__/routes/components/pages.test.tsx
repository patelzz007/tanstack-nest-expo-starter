import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vite-plus/test";

import { signInBrowser, signOutBrowser } from "../../../../test/auth/sessions";
import { installJsdomUiShims } from "../../../../test/showcase/jsdom-ui-shims";
import { stubBrowser, visit } from "../../../../test/showcase/visit";
import { SHOWCASE_CATALOG_ORDER } from "../../../features/showcase/showcase-catalog";

beforeAll((): void => {
  stubBrowser();
});

// A test that signs in leaves no session behind, even when it fails.
afterEach(signOutBrowser);

/** A generous wait: a page loads its examples on demand. */
const LOADS = { timeout: 15_000 };

function searchBox(): HTMLElement {
  return screen.getByRole("combobox", { name: "Search components and features" });
}

describe("showcase pages", () => {
  installJsdomUiShims();

  it("searches from the catalog with the S key and opens the feature picked", async () => {
    const router = visit("/components");
    await screen.findByRole("heading", { name: "Components" });

    act((): void => {
      fireEvent.keyDown(window, { key: "s" });
    });
    expect(document.activeElement).toBe(searchBox());

    fireEvent.change(searchBox(), { target: { value: "zzzz-no-such-thing" } });
    expect(await screen.findByText(/^No component or feature matches\./u)).toBeTruthy();

    fireEvent.change(searchBox(), { target: { value: "soft wrap" } });
    fireEvent.click(await screen.findByRole("option", { name: /^Soft Wrap/u }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/components/code-block"));
    expect(router.state.location.hash).toBe("soft-wrap");
  });

  it("opens a component picked from the search, without an anchor", async () => {
    const router = visit("/components");
    await screen.findByRole("heading", { name: "Components" });

    fireEvent.change(searchBox(), { target: { value: "aspectratio" } });
    fireEvent.click(await screen.findByRole("option", { name: /^AspectRatio/u }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/components/aspect-ratio"));
    expect(router.state.location.hash).toBe("");
  });

  it("shows each example live and, on the Code tab, its source", async () => {
    visit("/components/aspect-ratio");
    const [codeTab] = await screen.findAllByRole("tab", { name: "Code" }, LOADS);

    await userEvent.click(codeTab ?? document.body);

    expect(document.body.textContent).toContain("@repo/ui/components/aspect-ratio");
    expect((await screen.findAllByRole("link", { name: "Sign in to copy" })).at(0)?.getAttribute("href")).toBe(
      "/auth/login?returnTo=%2Fcomponents%2Faspect-ratio",
    );
    expect(screen.queryByRole("button", { name: "Copy code" })).toBeNull();
  });

  it("offers an admin the copy button in place of sign-in", async () => {
    await signInBrowser("admin");
    visit("/components/aspect-ratio");
    const [codeTab] = await screen.findAllByRole("tab", { name: "Code" }, LOADS);

    await userEvent.click(codeTab ?? document.body);

    expect((await screen.findAllByRole("button", { name: "Copy code" })).length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: "Sign in to copy" })).toBeNull();
  });

  it("reveals and hides the code of a do or don't side", async () => {
    visit("/components/aspect-ratio");
    const [show] = await screen.findAllByRole("button", { name: "Show code" }, LOADS);

    await userEvent.click(show ?? document.body);
    expect(screen.getByRole("button", { name: "Hide code" }).getAttribute("aria-expanded")).toBe("true");

    await userEvent.click(screen.getByRole("button", { name: "Hide code" }));
    expect(screen.queryByRole("button", { name: "Hide code" })).toBeNull();
  });

  it("offers only a next component on the first page and only a previous one on the last", async () => {
    const first = SHOWCASE_CATALOG_ORDER.at(0)?.entry.slug ?? "";
    const last = SHOWCASE_CATALOG_ORDER.at(-1)?.entry.slug ?? "";

    visit(`/components/${first}`);
    const firstNav = within(await screen.findByRole("navigation", { name: "More components" }, LOADS));
    expect(firstNav.getAllByRole("link")).toHaveLength(1);
    expect(firstNav.getByText("Next")).toBeTruthy();

    cleanup();
    visit(`/components/${last}`);
    await waitFor(() => expect(screen.getByText("Previous")).toBeTruthy(), LOADS);
  });

  it("scrolls to the feature the link names once the examples are there", async () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;

    visit("/components/code-block#soft-wrap");

    await waitFor(() => expect(scrolled).toHaveBeenCalled(), LOADS);
  });
});

describe("docs pages", () => {
  installJsdomUiShims();

  it.each(SHOWCASE_CATALOG_ORDER.map((item) => item.entry.slug))("renders the docs of %s", async (slug) => {
    visit(`/components/${slug}/docs`);

    expect(await screen.findByRole("navigation", { name: /docs$/u, hidden: true }, LOADS)).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "404" })).toBeNull();
  });

  it.each(SHOWCASE_CATALOG_ORDER.map((item) => item.entry.slug))("renders the page of %s", async (slug) => {
    visit(`/components/${slug}`);

    expect(await screen.findByRole("heading", { name: "Frequently asked questions" }, LOADS)).toBeTruthy();
  });

  it("has no docs for an unknown component", async () => {
    visit("/components/no-such/docs");

    expect(await screen.findByRole("heading", { name: "404" })).toBeTruthy();
  });
});
