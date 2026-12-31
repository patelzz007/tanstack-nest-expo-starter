// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { NativeSelect1Example } from "@/features/showcase/examples/native-select/native-select-1";

import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

describe("NativeSelect gallery interactions", (): void => {
  installJsdomUiShims();

  it("selects the picked option and keeps disabled options unavailable", (): void => {
    render(<NativeSelect1Example />, { wrapper: UiKitTestProviders });
    const select = screen.getByRole<HTMLSelectElement>("combobox");

    expect(select.value).toBe("");
    fireEvent.change(select, { target: { value: "banana" } });

    expect(select.value).toBe("banana");
    expect(screen.getByRole<HTMLOptionElement>("option", { name: "Banana" }).selected).toBe(true);
    expect(screen.getByRole<HTMLOptionElement>("option", { name: "Grapes" }).disabled).toBe(true);
  });
});
