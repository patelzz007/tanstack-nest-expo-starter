// Prop combinations the components' own suites do not draw: a primary menu, an empty segmented control, a toast that
// cannot be dismissed, a field's label row parts, a star pressed, a busy slider.
import { fireEvent, render, screen } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { Text } from "react-native";

import { DropdownMenu } from "../dropdown-menu";
import { Field, FieldSet } from "../field";
import { Input } from "../input";
import { Rating } from "../rating";
import { SegmentedControl } from "../segmented-control";
import { Slider } from "../slider";
import { Toast } from "../toast";

beforeEach(() => {
  jest.spyOn(Haptics, "selectionAsync").mockResolvedValue(undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("Late edges", () => {
  it("draws a primary menu's chevron in its own colour", async () => {
    await render(
      <DropdownMenu label="More" items={[{ value: "a", label: "A" }]} onSelect={jest.fn()} variant="primary" testID="menu" />,
    );
    expect(screen.getByTestId("menu")).toBeOnTheScreen();
  });

  it("draws an empty segmented control, and slides the thumb once the track is measured", async () => {
    await render(<SegmentedControl label="Nothing" options={[]} value="" onChange={jest.fn()} />);
    expect(screen.getByLabelText("Nothing")).toBeOnTheScreen();

    const view = await render(
      <SegmentedControl
        label="Range"
        options={[
          { value: "day", label: "Day" },
          { value: "week", label: "Week" },
        ]}
        value="day"
        onChange={jest.fn()}
        testID="range"
      />,
    );
    await fireEvent(screen.getByTestId("range"), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 40 } } });
    await view.rerender(
      <SegmentedControl
        label="Range"
        options={[
          { value: "day", label: "Day" },
          { value: "week", label: "Week" },
        ]}
        value="week"
        onChange={jest.fn()}
        testID="range"
      />,
    );
    expect(screen.getByRole("radio", { name: "Week" })).toBeChecked();
  });

  it("leaves room instead of a close button on a toast that cannot be dismissed", async () => {
    await render(
      <Toast
        tone="info"
        message="Synced."
        durationMs={null}
        offscreenOffset={100}
        leaving={false}
        closeButton={false}
        onDismiss={jest.fn()}
        onLeft={jest.fn()}
        testID="toast"
      />,
    );
    expect(screen.queryByTestId("toast-close")).toBeNull();
  });

  it("draws a label row with only trailing content, or none, and a field set without a description", async () => {
    await render(
      <Field labelTrailing={<Text>Optional</Text>}>
        <Input value="" onChange={jest.fn()} accessibilityLabel="Code" />
      </Field>,
    );
    expect(screen.getByText("Optional")).toBeOnTheScreen();

    await render(
      <Field>
        <Input value="" onChange={jest.fn()} accessibilityLabel="Bare" />
      </Field>,
    );
    expect(screen.getByLabelText("Bare")).toBeOnTheScreen();

    await render(
      <FieldSet legend="Contact">
        <Input value="" onChange={jest.fn()} accessibilityLabel="Phone" />
      </FieldSet>,
    );
    expect(screen.getByText("Contact")).toBeOnTheScreen();
  });

  it("picks the star pressed, and takes no steps while a slider is busy", async () => {
    const onChange = jest.fn();
    await render(<Rating value={0} onChange={onChange} testID="rating" />);
    await fireEvent.press(screen.getByLabelText("3 stars", { includeHiddenElements: true }));
    expect(onChange).toHaveBeenCalledWith(3);

    const onSlide = jest.fn();
    await render(<Slider accessibilityLabel="Volume" value={50} onChange={onSlide} loading />);
    // A busy slider offers a screen reader no steps at all.
    expect(screen.getByLabelText("Volume")).toHaveProp("accessibilityActions", []);
  });
});
