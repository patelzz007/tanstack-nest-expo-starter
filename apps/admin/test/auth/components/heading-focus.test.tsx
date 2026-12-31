import { act, cleanup, render, screen } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { AuthHeading } from "../../../src/features/auth/components/auth-shell";

let root: Root | undefined;

afterEach(async () => {
  await act(async () => root?.unmount());
  root = undefined;
  cleanup();
  document.body.innerHTML = "";
});

const heading = <AuthHeading title="Sign in to admin" description="Use the account you were invited with." />;

describe("the title of an auth page", () => {
  it("takes the focus when it opens without a page load, as after a link or a form", () => {
    render(heading);

    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1, name: "Sign in to admin" }));
  });

  it("leaves the focus alone on the page the server rendered, whose fields may already be in use", async () => {
    const container = document.createElement("div");
    container.innerHTML = renderToString(heading);
    document.body.append(container);

    await act(async () => {
      root = hydrateRoot(container, heading);
    });

    expect(document.activeElement).toBe(document.body);
  });

  it("leaves the focus in a field someone is typing in", () => {
    const field = document.createElement("input");
    document.body.append(field);
    field.focus();

    render(heading);

    expect(document.activeElement).toBe(field);
  });

  it("takes the focus again when its title changes in place", () => {
    const { rerender } = render(<AuthHeading title="Forgot your password?" description="Enter your email." />);
    // The focus leaves, as when the form that had it goes away.
    screen.getByRole("heading", { level: 1, name: "Forgot your password?" }).blur();

    rerender(<AuthHeading title="Check your email" description="We sent a link." />);

    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1, name: "Check your email" }));
  });
});
