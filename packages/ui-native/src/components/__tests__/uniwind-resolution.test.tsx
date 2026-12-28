import { fireEvent, render, screen } from "@testing-library/react-native";
import HouseIcon from "lucide-react-native/icons/house";
import * as React from "react";
// Components that read the theme through Uniwind, under the two ways a real stylesheet differs from Jest's neutral one:
// a CSS variable the theme does not define (nothing to draw with), and a class Uniwind resolves to a colour.
import type * as Zod from "zod";

import type * as UniwindMock from "../../../test/uniwind-mock";
import { BarChart } from "../chart";
import { Diagram } from "../diagram";
import { FileType } from "../file-type";
import { Icon } from "../icon";
import { IconStack } from "../icon-stack";
import { SignaturePad } from "../signature-pad";
import { Skeleton, SkeletonGroup } from "../skeleton";

jest.mock("uniwind", () => ({
  ...jest.requireActual<typeof UniwindMock>("../../../test/uniwind-mock"),
  // The theme defines none of the variables asked for, one at a time or as a list.
  useCSSVariable: (nameOrNames: string | readonly string[]): undefined | undefined[] => {
    const { z: schema } = jest.requireActual<typeof Zod>("zod");
    const list = schema.array(schema.string()).safeParse(nameOrNames);
    return list.success ? list.data.map((): undefined => undefined) : undefined;
  },
  // Every wrapped component gets the colour its class names; any colour will do.
  withUniwind:
    <TProps extends object>(Component: React.ComponentType<TProps>): ((props: TProps) => React.JSX.Element) =>
    (props: TProps): React.JSX.Element => <Component {...{ ...props, color: "teal" }} />,
}));

describe("Uniwind resolution", () => {
  it("draws no stack, diagram or chart and sweeps no bone while the theme lacks their colours", async () => {
    // A diagram stays loading without the theme it draws in.
    await render(<Diagram source="flowchart LR" caption="Flow" />);
    expect(screen.getByLabelText("Loading diagram…")).toBeOnTheScreen();

    // A file type keeps only its label without the theme's colours: the page shape is left out.
    await render(<FileType type="pdf" testID="file" />);
    expect(screen.getByTestId("file").children).toHaveLength(1);

    // The plot keeps its labels and its targets, but has no colours to draw a bar with.
    await render(
      <BarChart
        data={[{ label: "Jan", values: { desktop: 1 } }]}
        series={[{ key: "desktop", label: "Desktop", color: "chart-1" }]}
        accessibilityLabel="Visitors"
        testID="chart"
      />,
    );
    expect(screen.getByTestId("chart-plot")).toBeOnTheScreen();
    expect(screen.queryByTestId("chart-bars")).toBeNull();

    await render(<IconStack testID="stack" />);
    expect(screen.getByTestId("stack", { includeHiddenElements: true }).children).toHaveLength(0);

    await render(
      <SkeletonGroup accessibilityLabel="Loading">
        <Skeleton className="h-4 w-48" testID="bone" />
      </SkeletonGroup>,
    );
    expect(screen.queryByTestId("bone-sweep", { includeHiddenElements: true })).toBeNull();
  });

  it("hands a glyph and a signature's ink the colour their classes resolve to", async () => {
    await render(<Icon icon={HouseIcon} colorClassName="accent-primary" testID="icon" />);

    expect(screen.getByTestId("icon", { includeHiddenElements: true })).toHaveProp("stroke", "teal");

    await render(<SignaturePad strokes={[[{ x: 0.5, y: 0.5 }]]} onChange={jest.fn()} testID="pad" />);
    await fireEvent(screen.getByTestId("pad"), "layout", { nativeEvent: { layout: { width: 200, height: 100 } } });
    expect(screen.getByTestId("pad")).toBeOnTheScreen();
  });
});
