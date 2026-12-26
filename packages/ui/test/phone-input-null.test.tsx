import { PhoneInput } from "@repo/ui/components/phone-input";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement, ReactNode } from "react";
import type { Country } from "react-phone-number-input";

/*
 * Base UI types a single-value `onValueChange` as `Country | null`, but no user action in this picker
 * produces `null`. The Combobox is replaced here so that the contract can be exercised directly.
 */
vi.mock("@repo/ui/components/combobox", () => {
  const Nothing = (): null => null;

  return {
    Combobox: ({
      value,
      onValueChange,
      children,
    }: {
      value: Country | "";
      onValueChange: (country: Country | null) => void;
      children: ReactNode;
    }): ReactElement => (
      <>
        <output aria-label="Selected country">{value}</output>
        <button type="button" onClick={() => onValueChange(null)}>
          Report no country
        </button>
        <button type="button" onClick={() => onValueChange("DE")}>
          Report Germany
        </button>
        {children}
      </>
    ),
    ComboboxTrigger: ({ render: trigger }: { render: ReactElement }): ReactElement => trigger,
    ComboboxContent: Nothing,
    ComboboxEmpty: Nothing,
    ComboboxInput: Nothing,
    ComboboxItem: Nothing,
    ComboboxList: Nothing,
    ComboboxSeparator: Nothing,
    ComboboxValue: Nothing,
  };
});

const selected = (): HTMLElement => screen.getByRole("status", { name: "Selected country" });

describe("PhoneInput country picker contract", () => {
  it("keeps the selected country when the picker reports none", async () => {
    const onChange = vi.fn();
    render(<PhoneInput aria-label="Phone" defaultCountry="US" onChange={onChange} />);

    await userEvent.click(screen.getByRole("button", { name: "Report no country" }));

    expect(selected()).toHaveTextContent("US");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("switches country when the picker reports one", async () => {
    render(<PhoneInput aria-label="Phone" defaultCountry="US" />);

    await userEvent.click(screen.getByRole("button", { name: "Report Germany" }));

    expect(selected()).toHaveTextContent("DE");
  });
});
