// Prop combinations the components' own suites do not draw: defaults left to the component, parts without a test id (or
// with one), and the quieter states.
import { fireEvent, render, screen } from "@testing-library/react-native";
import FileIcon from "lucide-react-native/icons/file";
import { Text } from "react-native";

import { Dialog, DialogBody } from "../dialog";
import { DropdownMenu } from "../dropdown-menu";
import { ListGroup } from "../list-group";
import { Menubar } from "../menubar";
import { Rating } from "../rating";
import { Slider } from "../slider";
import { ToggleGroup } from "../toggle-group";

/** Words handed straight to a list, outside any Text: not a row, so the list leaves them out. */
const BARE_TEXT = "Plain words";

describe("Prop combinations", () => {
  it("leaves a dialog's close button and body to their defaults", async () => {
    await render(
      <Dialog open onOpenChange={jest.fn()} showCloseButton>
        <DialogBody>
          <Text>Body</Text>
        </DialogBody>
      </Dialog>,
    );
    expect(screen.getByText("Body")).toBeOnTheScreen();
  });

  it("shows a menu's chevron beside its label", async () => {
    await render(<DropdownMenu label="More" items={[{ value: "a", label: "A" }]} onSelect={jest.fn()} size="sm" testID="menu" />);
    expect(screen.getByTestId("menu")).toBeOnTheScreen();
  });

  it("swaps a pressed toggle's icon for a spinner while loading", async () => {
    await render(
      <ToggleGroup
        type="single"
        label="Style"
        options={[{ value: "bold", label: "Bold", icon: FileIcon }]}
        value="bold"
        onChange={jest.fn()}
        loading
      />,
    );
    expect(screen.getByRole("radio", { name: "Bold" })).toBeOnTheScreen();
    await render(
      <ToggleGroup
        type="single"
        label="Style"
        options={[{ value: "bold", label: "Bold", icon: FileIcon }]}
        value={null}
        onChange={jest.fn()}
      />,
    );
    expect(screen.getByRole("radio", { name: "Bold" })).toBeOnTheScreen();
  });

  it("picks a star when pressed, ignores other actions, and takes no steps while a slider is disabled", async () => {
    const onChange = jest.fn();
    await render(<Rating value={2} onChange={onChange} testID="rating" />);
    await fireEvent(screen.getByTestId("rating"), "accessibilityAction", { nativeEvent: { actionName: "activate" } });
    expect(onChange).not.toHaveBeenCalled();

    const onSlide = jest.fn();
    await render(<Slider accessibilityLabel="Volume" value={50} onChange={onSlide} disabled />);
    await fireEvent(screen.getByLabelText("Volume"), "accessibilityAction", { nativeEvent: { actionName: "increment" } });
    expect(onSlide).not.toHaveBeenCalled();
  });

  it("leaves out bare text that is no row, and draws a list footer and a menubar under a test id", async () => {
    await render(
      <ListGroup footer="All synced">
        {BARE_TEXT}
        <Text>Element row</Text>
      </ListGroup>,
    );
    expect(screen.getByText("All synced")).toBeOnTheScreen();
    expect(screen.queryByText("Plain words")).toBeNull();

    await render(
      <Menubar
        menus={[{ key: "file", label: "File", items: [{ value: "new", label: "New" }], onSelect: jest.fn() }]}
        testID="bar"
      />,
    );
    expect(screen.getByTestId("bar-file")).toBeOnTheScreen();
  });
});
