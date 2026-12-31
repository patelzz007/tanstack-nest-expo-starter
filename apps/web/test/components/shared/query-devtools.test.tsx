import { cleanup, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: (): ReactElement => <p>The devtools</p> }));

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("QueryDevtools", () => {
  it("shows the devtools while developing", async () => {
    vi.stubEnv("DEV", true);
    const { QueryDevtools } = await import("../../../src/components/shared/query-devtools");
    render(<QueryDevtools />);

    expect(await screen.findByText("The devtools")).toBeDefined();
  });

  it("shows nothing in production", async () => {
    vi.stubEnv("DEV", false);
    const { QueryDevtools } = await import("../../../src/components/shared/query-devtools");
    const { container } = render(<QueryDevtools />);

    expect(container.innerHTML).toBe("");
  });
});
