import { AuthUnavailableError } from "@repo/auth";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../../packages/ui/test/axe";
import { startBrowser, stopBrowser, visit } from "../../../../test/auth/app";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

beforeEach(startBrowser);
afterEach(() => {
  stopBrowser();
  vi.restoreAllMocks();
});

/** The message of the error the gateway throws, which the page must not show. */
const RAW_MESSAGE = "connect ECONNREFUSED 10.0.0.7:443";

describe("a page that fails to load", () => {
  it("says so plainly, with its own title, and never the raw error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    visit("/", (router) => {
      vi.spyOn(router.options.context.auth, "getSession").mockRejectedValue(
        new AuthUnavailableError({ cause: new Error(RAW_MESSAGE) }),
      );
    });

    expect(await screen.findByRole("heading", { level: 1, name: "Something went wrong" })).toBeDefined();
    expect(document.title).toBe("Something went wrong");
    expect(document.body.textContent).not.toContain(RAW_MESSAGE);
    expect(screen.getByRole("link", { name: "Go to the home page" }).getAttribute("href")).toBe("/");
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("loads the page again on Try again, once the server answers", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const router = visit("/", (opened) => {
      vi.spyOn(opened.options.context.auth, "getSession").mockRejectedValueOnce(
        new AuthUnavailableError({ cause: new Error(RAW_MESSAGE) }),
      );
    });

    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Web" })).toBeDefined();
    await waitFor(() => expect(router.state.status).toBe("idle"));
  });
});
