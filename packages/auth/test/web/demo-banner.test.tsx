/** @vitest-environment jsdom */
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DEMO_BANNER_MESSAGE, DemoBanner } from "../../src/web/demo-banner";
import { accessibilityViolations } from "../axe";

describe("DemoBanner", () => {
  it("says the sign-in is a demo, as a note that stays and has nothing to close, and passes axe", async () => {
    const { container } = render(<DemoBanner className="mb-4" />);
    const note = screen.getByRole("note");

    expect(note).toHaveTextContent("Demo sign-in: accounts are not real and no email is sent.");
    expect(DEMO_BANNER_MESSAGE).toBe("Demo sign-in: accounts are not real and no email is sent.");
    expect(note).toHaveClass("mb-4");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(container.querySelector("details")).toBeNull();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("takes the app's own words", () => {
    render(<DemoBanner message="Demo admin: nothing here is real." />);

    expect(screen.getByRole("note")).toHaveTextContent("Demo admin: nothing here is real.");
  });
});
