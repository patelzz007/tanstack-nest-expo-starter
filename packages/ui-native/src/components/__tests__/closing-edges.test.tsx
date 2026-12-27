import { fireEvent, render, screen, within } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import HomeIcon from "lucide-react-native/icons/home";
import { View } from "react-native";

// The last paths a component takes only in an uncommon arrangement: a strength bar measured before its score changes,
// and a number no longer valid in the picked country.
import { Breadcrumb } from "../breadcrumb";
import { CalendarNavigator } from "../calendar-navigator";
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

describe("Closing edges of the navigation and calendar parts", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("tints a current crumb's icon, and a plain button crumb with nowhere to go does nothing when pressed", async () => {
    const onPress = jest.fn();
    await render(
      <Breadcrumb
        variant="card"
        items={[
          { key: "docs", label: "Docs", onPress },
          { key: "home", label: "Home", icon: HomeIcon },
        ]}
      />,
    );
    expect(screen.getByText("Home")).toBeOnTheScreen();

    await screen.rerender(
      <Breadcrumb
        variant="buttons"
        items={[
          { key: "draft", label: "Drafts" },
          { key: "home", label: "Home", onPress },
        ]}
      />,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Drafts" }));
    expect(onPress).not.toHaveBeenCalled();
  });

  it("closes the year list with its own toggle, and scrolls it to the shown year once laid out", async () => {
    jest.spyOn(Haptics, "selectionAsync").mockResolvedValue(undefined);
    await render(
      <CalendarNavigator
        month={{ year: 2025, month: 1 }}
        minMonth={{ year: 2015, month: 1 }}
        maxMonth={{ year: 2026, month: 12 }}
        locale="en-MY"
        onMonthChange={jest.fn()}
      >
        <View testID="days" />
      </CalendarNavigator>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Year: 2025" }));
    await fireEvent(screen.getByTestId("year-list"), "layout", LAYOUT);
    expect(screen.getByTestId("year-2025")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Year: 2025" }));
    expect(screen.getByTestId("days")).toBeOnTheScreen();
  });
});
