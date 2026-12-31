import { PhoneInput } from "@repo/ui/components/phone-input";
// A phone field with no country chosen: the country button shows a globe and is named for an international number.
import { render, screen } from "@testing-library/react";

describe("PhoneInput with no country", () => {
  it("names the country button for an international number and shows a globe", (): void => {
    render(<PhoneInput aria-label="Phone number" />);
    const button = screen.getByRole("combobox", { name: "Country: International" });
    expect(button.querySelector("svg.lucide-globe")).not.toBeNull();
  });
});
