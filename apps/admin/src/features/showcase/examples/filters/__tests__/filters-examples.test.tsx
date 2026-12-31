// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { Filters3Example } from "@/features/showcase/examples/filters/filters-3";
import { Filters11Example } from "@/features/showcase/examples/filters/filters-11";

import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

describe("Filters gallery example interactions", (): void => {
  installJsdomUiShims();

  it("adds a filter from the chip row's field picker", (): void => {
    render(<Filters3Example />, { wrapper: UiKitTestProviders });
    const toolbar = screen.getByRole("toolbar", { name: "Filters" });
    const before = within(toolbar).getAllByRole("group").length;

    fireEvent.click(screen.getByRole("button", { name: "Add filter" }));
    fireEvent.click(screen.getByRole("option", { name: "Title" }));

    expect(within(toolbar).getAllByRole("group").length).toBe(before + 1);
  });

  it("adding a condition in the inline builder updates the shown query", (): void => {
    render(<Filters11Example />, { wrapper: UiKitTestProviders });
    // The seed holds four rules: one, a group of two, and one more.
    expect(screen.getByText("4 rules")).toBeTruthy();
    expect(screen.getByText(/repository_stars >= 100/)).toBeTruthy();

    // The footer's Add filter, last in document order, appends to the root group.
    const rootAdd = screen.getAllByRole("button", { name: "Add filter" }).at(-1);
    if (rootAdd === undefined) throw new Error("the builder renders no Add filter button");
    fireEvent.click(rootAdd);

    expect(screen.getByText("5 rules")).toBeTruthy();
  });
});
