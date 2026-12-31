import { contract } from "@repo/contracts";
import type { AdminClient } from "@repo/query/admin";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { failure, success } from "../../../../../packages/query/test/fake-api";
import { DemoApi } from "../../../../../packages/query/test/stub-api";
import { ApiHealth, StreamedApiHealth } from "../../../src/components/shared/api-health";
import { createTodoClient } from "../../todos/client";
import { providersOf } from "../../todos/providers";

/** A client on a fake API. */
function start(): { api: DemoApi; client: AdminClient } {
  const api = new DemoApi([]);
  return { api, client: createTodoClient(api).client };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("ApiHealth", () => {
  it("shows that the API answers", async () => {
    const { client } = start();
    render(<ApiHealth />, { wrapper: providersOf(client) });

    expect(screen.getByRole("status").textContent).toBe("API status: checking");
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("API status: ok"));
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("checks again when asked, after the API did not answer", async () => {
    const { api, client } = start();
    const { handler } = api;
    api.handler = (): Response => failure("NOT_FOUND");
    render(<ApiHealth />, { wrapper: providersOf(client) });
    const button = await screen.findByRole("button", { name: "Check again" });
    expect(screen.getByRole("status").textContent).toBe("API status: unreachable");

    api.handler = handler;
    fireEvent.click(button);

    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("API status: ok"));
  });
});

describe("StreamedApiHealth", () => {
  it.each([
    { uptime: 59, words: "started less than a minute ago" },
    { uptime: 60, words: "running for 1 minute" },
    { uptime: 125, words: "running for 2 minutes" },
  ])("says how long the API has been running after $uptime seconds", async ({ uptime, words }) => {
    const { api, client } = start();
    api.handler = (): Response => success(contract.health.check, { status: "ok", uptime, timestamp: 1 });
    render(<StreamedApiHealth />, { wrapper: providersOf(client) });

    expect(screen.getByText("API: checking…")).toBeDefined();
    expect(await screen.findByText(`API: ok, ${words}`)).toBeDefined();
  });

  it("does not take the page down with it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { api, client } = start();
    api.handler = (): Response => failure("NOT_FOUND");
    render(<StreamedApiHealth />, { wrapper: providersOf(client) });

    expect(await screen.findByText("API: unreachable")).toBeDefined();
  });

  it("follows the API once it answers again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { api, client } = start();
    const { handler } = api;
    api.handler = (): Response => failure("NOT_FOUND");
    render(<StreamedApiHealth />, { wrapper: providersOf(client) });
    const button = await screen.findByRole<HTMLButtonElement>("button", { name: "Check again" });
    await waitFor(() => expect(button.disabled).toBe(false));
    expect(screen.getByText("API: unreachable")).toBeDefined();

    api.handler = handler;
    fireEvent.click(button);

    expect(await screen.findByText("API: ok, running for 2 minutes")).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
