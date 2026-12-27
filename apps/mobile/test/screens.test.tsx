import { cleanup, render, screen } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import RootLayout from "../src/app/_layout";
import HomeScreen from "../src/app/index";

vi.mock("react-native", () => ({
  View: ({ children }: { children: ReactNode }): ReactElement => <div>{children}</div>,
  Text: ({ children }: { children: ReactNode }): ReactElement => <span>{children}</span>,
}));

vi.mock("expo-router", () => ({
  Stack: ({ screenOptions }: { screenOptions: { headerShown: boolean } }): ReactElement => (
    <nav>{screenOptions.headerShown ? "with header" : "without header"}</nav>
  ),
}));

afterEach(() => {
  cleanup();
});

describe("mobile screens", () => {
  it("navigates without the native header", () => {
    render(<RootLayout />);

    expect(screen.getByRole("navigation").textContent).toBe("without header");
  });

  it("greets on the home screen", () => {
    render(<HomeScreen />);

    expect(screen.getByText("Mobile")).toBeDefined();
    expect(screen.getByText("Expo + Uniwind is ready.")).toBeDefined();
  });
});
