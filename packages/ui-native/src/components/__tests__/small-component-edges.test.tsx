import { fireEvent, render, screen } from "@testing-library/react-native";
import FileIcon from "lucide-react-native/icons/file";
import { Text, View } from "react-native";

// The less-travelled prop combinations of the small components, which their own suites do not draw.
import { Card } from "../card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../collapsible";
import { InputOTP } from "../input-otp";

describe("InputOTP edges", () => {
  it("keeps what is typed as it is when no normalizer is given, up to its length", async () => {
    const onChange = jest.fn();
    await render(<InputOTP accessibilityLabel="Code" value="" onChange={onChange} length={4} testID="otp" />);

    await fireEvent.changeText(screen.getByLabelText("Code"), "ab12cd");

    expect(onChange).toHaveBeenCalledWith("ab12");
  });
});

jest.mock("lucide-react-native/icons/chevron-right", () => ({ __esModule: true, default: mockGlyph("chevron-right") }));
jest.mock("lucide-react-native/icons/file", () => ({ __esModule: true, default: mockGlyph("file") }));
jest.mock("lucide-react-native/icons/minus", () => ({ __esModule: true, default: mockGlyph("minus") }));

/** A stand-in glyph that carries its name as a test id and its drawn size as a prop, so a case can read both. */
function mockGlyph(name: string): (props: { readonly size: number }) => React.JSX.Element {
  // `View` is read when the glyph draws, long after the imports have run.
  return function Glyph({ size }: { readonly size: number }): React.JSX.Element {
    return <View testID={`glyph-${name}`} accessibilityValue={{ now: size }} />;
  };
}

function glyphShown(name: string): boolean {
  return screen.queryByTestId(`glyph-${name}`, { includeHiddenElements: true }) !== null;
}

describe("Card edges", () => {
  it("draws a titled card without a description", async () => {
    await render(
      <Card title="Billing" testID="card">
        <Text>Paid in full</Text>
      </Card>,
    );

    expect(screen.getByText("Billing")).toBeOnTheScreen();
    expect(screen.getByText("Paid in full")).toBeOnTheScreen();
  });
});

describe("Collapsible edges", () => {
  it("points a closed start chevron right, draws the trigger's glyph, and an open plus as a minus", async () => {
    await render(
      <Collapsible open={false} onOpenChange={jest.fn()}>
        <CollapsibleTrigger label="Steps" indicator="chevron-start" icon={FileIcon} />
        <CollapsibleContent>
          <Text>Install</Text>
        </CollapsibleContent>
      </Collapsible>,
    );
    expect(glyphShown("chevron-right")).toBe(true);
    expect(glyphShown("file")).toBe(true);

    await render(
      <Collapsible open onOpenChange={jest.fn()}>
        <CollapsibleTrigger label="More" indicator="plus" />
        <CollapsibleContent>
          <Text>Hidden part</Text>
        </CollapsibleContent>
      </Collapsible>,
    );
    expect(glyphShown("minus")).toBe(true);
  });
});
