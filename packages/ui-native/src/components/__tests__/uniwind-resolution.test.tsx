// Components that read the theme through Uniwind, under the two ways a real stylesheet differs from Jest's neutral one:
// a CSS variable the theme does not define (nothing to draw with), and a class Uniwind resolves to a colour.
import { render, screen } from "@testing-library/react-native";
import HouseIcon from "lucide-react-native/icons/house";
import * as React from "react";

import type * as UniwindMock from "../../../test/uniwind-mock";
import { Icon } from "../icon";
import { IconStack } from "../icon-stack";
import { Skeleton, SkeletonGroup } from "../skeleton";

jest.mock("uniwind", () => ({
  ...jest.requireActual<typeof UniwindMock>("../../../test/uniwind-mock"),
  // The theme defines none of the variables asked for.
  useCSSVariable: (): undefined => undefined,
  // Every wrapped component gets the colour its class names; any colour will do.
  withUniwind:
    <TProps extends object>(Component: React.ComponentType<TProps>): ((props: TProps) => React.JSX.Element) =>
    (props: TProps): React.JSX.Element => <Component {...{ ...props, color: "teal" }} />,
}));

describe("Uniwind resolution", () => {
  it("draws no stack and sweeps no bone while the theme lacks their colours", async () => {
    await render(<IconStack testID="stack" />);
    expect(screen.getByTestId("stack", { includeHiddenElements: true }).children).toHaveLength(0);

    await render(
      <SkeletonGroup accessibilityLabel="Loading">
        <Skeleton className="h-4 w-48" testID="bone" />
      </SkeletonGroup>,
    );
    expect(screen.queryByTestId("bone-sweep", { includeHiddenElements: true })).toBeNull();
  });

  it("hands a glyph the colour its class resolves to", async () => {
    await render(<Icon icon={HouseIcon} colorClassName="accent-primary" testID="icon" />);

    expect(screen.getByTestId("icon", { includeHiddenElements: true })).toHaveProp("stroke", "teal");
  });
});
