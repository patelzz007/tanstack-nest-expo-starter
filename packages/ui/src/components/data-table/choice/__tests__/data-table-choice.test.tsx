// The grid's choice is the kit's Select: it shows the chosen option's label (or the placeholder), lists the options,
// hands back the option picked, keeps disabled options unpickable, adds no live region of its own and passes axe.
import { choicePickHandler, DataTableChoice, type DataTableChoiceOption } from "@repo/ui/components/data-table";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { choose, optionNames } from "../../../../../test/choose";

/** A size, as a choice. */
interface SizeOption extends DataTableChoiceOption {
  readonly size: number;
}

const SIZES: readonly SizeOption[] = [
  { value: "10", label: "10", size: 10 },
  { value: "20", label: "20", size: 20 },
  { value: "50", label: "50", size: 50, disabled: true },
];

describe("DataTableChoice", () => {
  it("shows the chosen label, lists the options and hands back the option picked", async () => {
    const user = userEvent.setup();
    const onPick = vi.fn<(option: SizeOption) => void>();
    const ref = React.createRef<HTMLButtonElement>();
    render(
      <>
        <label htmlFor="size">Rows per page</label>
        <DataTableChoice<SizeOption> ref={ref} id="size" value="10" options={SIZES} onPick={onPick} />
      </>,
    );
    const trigger = screen.getByRole("combobox", { name: "Rows per page" });
    expect(ref.current).toBe(trigger);
    expect(trigger).toHaveTextContent("10");
    expect(trigger).toHaveAttribute("data-size", "sm");
    expect(await optionNames(user, trigger)).toEqual(["10", "20", "50"]);
    await waitFor((): void => expect(screen.queryByRole("listbox")).toBeNull());
    await choose(user, trigger, "20");
    expect(onPick).toHaveBeenCalledWith(SIZES.at(1));
    // The DataTable owns the one live region; the choice adds none of its own.
    expect(document.querySelector("[aria-live]")).toBeNull();
    await user.click(trigger);
    expect(await screen.findByRole("option", { name: "50" })).toHaveAttribute("aria-disabled", "true");
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("shows the placeholder for no value or one it does not offer, at the default size when asked", () => {
    const { rerender } = render(
      <DataTableChoice aria-label="Rep" placeholder="Pick a rep" size="default" value={null} options={SIZES} onPick={vi.fn()} />,
    );
    const trigger = screen.getByRole("combobox", { name: "Rep" });
    expect(trigger).toHaveTextContent("Pick a rep");
    expect(trigger).toHaveAttribute("data-size", "default");
    rerender(
      <DataTableChoice aria-label="Rep" placeholder="Pick a rep" value="gone" options={SIZES} onPick={vi.fn()} disabled />,
    );
    expect(screen.getByRole("combobox", { name: "Rep" })).toHaveTextContent("Pick a rep");
    expect(screen.getByRole("combobox", { name: "Rep" })).toBeDisabled();
  });

  it("opens at once when asked, and says when its list opens and closes", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn<(open: boolean) => void>();
    render(
      <DataTableChoice aria-label="Rows" value="10" options={SIZES} onPick={vi.fn()} defaultOpen onOpenChange={onOpenChange} />,
    );
    expect(await screen.findByRole("listbox")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor((): void => expect(screen.queryByRole("listbox")).toBeNull());
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("ignores a change to no value, or to a value it does not offer", () => {
    const onPick = vi.fn<(option: SizeOption) => void>();
    const handle = choicePickHandler(SIZES, onPick);
    handle(null);
    handle("gone");
    expect(onPick).not.toHaveBeenCalled();
    handle("20");
    expect(onPick).toHaveBeenCalledWith(SIZES.at(1));
  });
});
