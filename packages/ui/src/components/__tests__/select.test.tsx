import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const fruits = ["Lime", "Lemon", "Yuzu", "Fig"].map((fruit) => ({ value: fruit, label: fruit }));

const Fruit = ({ onValueChange, disabled }: { onValueChange?: (value: string | null) => void; disabled?: boolean }) => (
  <Select items={fruits} disabled={disabled} onValueChange={(value: string | null) => onValueChange?.(value)}>
    <SelectTrigger aria-label="Fruit">
      <SelectValue placeholder="Pick a fruit" />
    </SelectTrigger>
    <SelectContent>
      <SelectGroup>
        <SelectLabel>Citrus</SelectLabel>
        <SelectItem value="Lime">Lime</SelectItem>
        <SelectItem value="Lemon">Lemon</SelectItem>
        <SelectItem value="Yuzu" disabled>
          Yuzu
        </SelectItem>
      </SelectGroup>
    </SelectContent>
  </Select>
);

describe("Select", () => {
  it("shows the placeholder while closed", () => {
    render(<Fruit />);

    expect(screen.getByRole("combobox", { name: "Fruit" })).toHaveTextContent("Pick a fruit");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("picks an option and shows it in the trigger", async () => {
    const onValueChange = vi.fn();
    render(<Fruit onValueChange={onValueChange} />);
    const trigger = screen.getByRole("combobox");

    await userEvent.click(trigger);
    expect(await screen.findByRole("group", { name: "Citrus" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("option", { name: "Lemon" }));

    expect(onValueChange).toHaveBeenCalledWith("Lemon");
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
    expect(trigger).toHaveTextContent("Lemon");
  });

  it("can be operated with the keyboard", async () => {
    const onValueChange = vi.fn();
    render(<Fruit onValueChange={onValueChange} />);

    await userEvent.tab();
    await userEvent.keyboard("{Enter}");
    await screen.findByRole("listbox");
    await waitFor(() => expect(screen.getByRole("option", { name: "Lime" })).toHaveFocus());
    await userEvent.keyboard("{ArrowDown}{Enter}");

    expect(onValueChange).toHaveBeenCalledWith("Lemon");
  });

  it("marks disabled options", async () => {
    render(<Fruit />);

    await userEvent.click(screen.getByRole("combobox"));

    expect(await screen.findByRole("option", { name: "Yuzu" })).toHaveAttribute("aria-disabled", "true");
  });

  it("does not open when disabled", async () => {
    render(<Fruit disabled />);

    await userEvent.click(screen.getByRole("combobox"));

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("can separate groups of options", async () => {
    render(
      <Select items={fruits} defaultOpen>
        <SelectTrigger aria-label="Fruit">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="Lime">Lime</SelectItem>
          <SelectSeparator data-testid="separator" />
          <SelectItem value="Fig">Fig</SelectItem>
        </SelectContent>
      </Select>,
    );

    expect(await screen.findByTestId("separator")).toHaveAttribute("data-slot", "select-separator");
  });
});
