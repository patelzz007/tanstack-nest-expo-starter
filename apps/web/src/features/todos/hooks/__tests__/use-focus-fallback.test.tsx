import { act, cleanup, render, screen } from "@testing-library/react";
import { type JSX, useRef, useState } from "react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { useFocusFallback } from "../use-focus-fallback";

/** A list whose items can go, with a heading to fall back to. */
function List({ hasArea = true }: { readonly hasArea?: boolean }): JSX.Element {
  const area = useRef<HTMLUListElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [items, setItems] = useState(["one", "two"]);
  useFocusFallback(area, heading);
  const list = (
    <ul ref={area}>
      {items.map((item) => (
        <li key={item}>
          <button type="button" onClick={(): void => setItems((shown) => shown.filter((other) => other !== item))}>
            {item}
          </button>
        </li>
      ))}
    </ul>
  );
  return (
    <>
      <h1 ref={heading} tabIndex={-1}>
        Heading
      </h1>
      <button type="button" onClick={(): void => setItems(["one"])}>
        Keep one
      </button>
      {hasArea ? list : null}
    </>
  );
}

/** Focuses a button and presses it. */
function press(name: string): void {
  const button = screen.getByRole("button", { name });
  act(() => button.focus());
  act(() => button.click());
}

afterEach(cleanup);

describe("useFocusFallback", () => {
  it("gives the focus to the fallback when what had it inside the area is gone", async () => {
    render(<List />);

    press("two");

    await act(async () => undefined);
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Heading" }));
  });

  it("leaves the focus alone when it was outside the area, or stays in it", async () => {
    render(<List />);
    press("one");
    await act(async () => undefined);
    screen.getByRole("button", { name: "two" }).focus();

    press("Keep one");
    await act(async () => undefined);

    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Keep one" }));
  });

  it("does nothing while the area changes before anything in it had the focus", async () => {
    render(<List />);

    act(() => screen.getByRole("button", { name: "two" }).click());
    await act(async () => undefined);

    expect(document.activeElement).toBe(document.body);
  });

  it("does nothing without an area", () => {
    render(<List hasArea={false} />);

    expect(screen.queryByRole("list")).toBeNull();
  });
});
