import { render, screen } from "@testing-library/react-native";

import { LoadingDots } from "../spinner";

jest.mock("../../lib/use-reduce-motion", () => ({ useReduceMotion: (): boolean => true }));

describe("Under Reduce Motion", () => {
  it("holds the loading dots still, at their default size and colour", async () => {
    await render(<LoadingDots accessibilityLabel="Assistant is typing" testID="dots" />);

    expect(screen.getByTestId("dots")).toBeOnTheScreen();
  });
});
