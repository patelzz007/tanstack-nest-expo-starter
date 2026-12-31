import { act, cleanup, render, screen } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { AuthHeading } from "../../../src/features/auth/components/auth-frame";

let root: Root | undefined;

afterEach(async () => {
  await act(async () => root?.unmount());
  root = undefined;
  cleanup();
  document.body.innerHTML = "";
});

const heading = <AuthHeading title="Sign in" description="Welcome back." />;

describe("the title of an auth page", () => {
  it("takes the focus when it opens without a page load, as after a link or a form", () => {
    render(heading);

    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1, name: "Sign in" }));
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

  it("takes the focus again when the page changes its state in place, as from a form to “Check your email”", () => {
    const { rerender } = render(heading);
    const button = document.createElement("button");
    document.body.append(button);
    // The form's button had the focus, and is gone with the form.
    button.focus();
    button.remove();

    rerender(<AuthHeading title="Check your email" description="We sent you a link." />);

    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1, name: "Check your email" }));
  });

  it("takes the focus when the state changes on the page the server rendered, after leaving it alone at first", async () => {
    const container = document.createElement("div");
    container.innerHTML = renderToString(heading);
    document.body.append(container);
    await act(async () => {
      root = hydrateRoot(container, heading);
    });
    expect(document.activeElement).toBe(document.body);

    await act(async () => root?.render(<AuthHeading title="Check your email" description="We sent you a link." />));

    expect(document.activeElement?.textContent).toBe("Check your email");
  });

  it("leaves the focus in a field someone is typing in", () => {
    const field = document.createElement("input");
    document.body.append(field);
    field.focus();

    render(heading);

    expect(document.activeElement).toBe(field);
  });
});
