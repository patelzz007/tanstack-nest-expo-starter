import { act, fireEvent, render, screen } from "@testing-library/react-native";
import * as React from "react";
import Animated, { getAnimatedStyle } from "react-native-reanimated";

import { SHEET_MOTION } from "../motion";
import { SHEET_SCRIM_OPACITY, useSheetMotion } from "../use-sheet-motion";

/** One animation frame, in ms. */
const FRAME_MS = 16;

function Sheet({ visible }: { readonly visible: boolean }): React.JSX.Element {
  const { backdropStyle, sheetStyle, measureSheet } = useSheetMotion(visible);
  return (
    <>
      <Animated.View testID="backdrop" style={backdropStyle} />
      <Animated.View testID="sheet" style={sheetStyle} onLayout={measureSheet} />
    </>
  );
}

beforeEach((): void => {
  jest.useFakeTimers();
});

afterEach((): void => {
  jest.useRealTimers();
});

describe("useSheetMotion", () => {
  it("starts the sheet its own height below, then brings it up as the backdrop fades in", async () => {
    await render(<Sheet visible={false} />);
    await fireEvent(screen.getByTestId("sheet"), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 400 } } });
    await act((): void => {
      jest.advanceTimersByTime(FRAME_MS);
    });

    expect(getAnimatedStyle(screen.getByTestId("sheet"))).toMatchObject({ transform: [{ translateY: 400 }] });

    await screen.rerender(<Sheet visible />);
    await act((): void => {
      jest.advanceTimersByTime(SHEET_MOTION.enter.duration * 2);
    });

    expect(getAnimatedStyle(screen.getByTestId("sheet"))).toMatchObject({ transform: [{ translateY: 0 }] });
    expect(getAnimatedStyle(screen.getByTestId("backdrop"))).toMatchObject({ opacity: SHEET_SCRIM_OPACITY });
  });
});
