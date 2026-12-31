import { PhoneInput } from "@repo/ui/components/phone-input";
// A country the flag set has no picture for. The library types its flags as a partial set (a country can ship before
// its flag does), so the picker draws a globe in its place rather than nothing. The set here leaves Malaysia out.
import { render, screen } from "@testing-library/react";

vi.mock("react-phone-number-input/flags", async (importOriginal) => {
  const { default: allFlags } = await importOriginal<typeof import("react-phone-number-input/flags")>();
  return { default: Object.fromEntries(Object.entries(allFlags).filter(([country]): boolean => country !== "MY")) };
});

describe("PhoneInput with a country that has no flag", () => {
  it("draws a globe for that country", (): void => {
    render(<PhoneInput aria-label="Phone number" defaultCountry="MY" countries={["MY", "SG"]} />);

    const trigger = screen.getByRole("combobox", { name: "Country: Malaysia" });
    expect(trigger.querySelector("svg.lucide-globe")).not.toBeNull();
  });
});
