// The last paths a component takes only in an uncommon arrangement: a strength bar measured before its score changes,
// and a number no longer valid in the picked country.
import { fireEvent, render, screen, within } from "@testing-library/react-native";

import { PasswordStrengthMeter } from "../password-strength-meter";
import { PhoneInput } from "../phone-input";

const LAYOUT = { nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 220 } } };

describe("Closing edges", () => {
  it("slides the strength bar once measured, when the score changes", async () => {
    await render(<PasswordStrengthMeter score={1} label="Weak" percent={25} />);
    await fireEvent(screen.getByRole("progressbar"), "layout", LAYOUT);
    await screen.rerender(<PasswordStrengthMeter score={3} label="Good" percent={75} />);
    expect(screen.getByRole("progressbar", { name: "Password strength: Good" })).toBeOnTheScreen();
  });

  it("empties a number the picked country cannot hold", async () => {
    const onChange = jest.fn();
    await render(<PhoneInput value="+39012" onChange={onChange} defaultCountry="IT" accessibilityLabel="Phone" testID="phone" />);
    await fireEvent.press(screen.getByRole("button", { name: "Country: Italy" }));
    const sheet = screen.getByTestId("phone-countries");
    await fireEvent.changeText(within(sheet).getByPlaceholderText("Search countries"), "verde");
    await fireEvent.press(within(sheet).getByText(/Verde/u));
    expect(onChange).toHaveBeenLastCalledWith("");
  });
});
