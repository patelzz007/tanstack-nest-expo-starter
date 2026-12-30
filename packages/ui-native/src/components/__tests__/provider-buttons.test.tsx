import { fireEvent, render, screen } from "@testing-library/react-native";
import * as React from "react";
import type { ViewInstance } from "react-native";

import { type ProviderButtonItem, ProviderButtons, providerRows } from "../provider-buttons";
import type { SvgGlyph } from "../provider-logo";

type ProviderId = "google" | "apple" | "microsoft" | "github" | "facebook" | "x";

const GLYPH: SvgGlyph = { viewBox: "0 0 24 24", paths: [{ d: "M0 0h24v24H0z", fill: "currentColor" }] };

const PROVIDERS: readonly ProviderButtonItem<ProviderId>[] = [
  { id: "google", label: "Google", glyph: GLYPH },
  { id: "apple", label: "Apple", glyph: GLYPH },
  { id: "microsoft", label: "Microsoft", glyph: GLYPH },
  { id: "github", label: "GitHub", glyph: GLYPH },
  { id: "facebook", label: "Facebook", glyph: GLYPH },
  { id: "x", label: "X", glyph: GLYPH },
];

const LABELS: readonly string[] = PROVIDERS.map((provider) => provider.label);

/** Each row's button names, top to bottom. */
function rowsOnScreen(): string[][] {
  return screen
    .getByTestId("providers")
    .queryAll((instance): boolean => String(instance.props.className).includes("flex-row gap-2"))
    .map((row) => row.queryAll((instance): boolean => instance.props.accessibilityRole === "button"))
    .map((buttons) => buttons.map((button): string => String(button.props.accessibilityLabel)));
}

describe("ProviderButtons", () => {
  it("writes the divider's text above one labelled button per provider", async () => {
    await render(<ProviderButtons label="Or continue with" providers={PROVIDERS} onSelect={jest.fn()} />);

    expect(screen.getByText("Or continue with")).toBeOnTheScreen();
    for (const label of LABELS) {
      expect(screen.getByRole("button", { name: label })).toBeOnTheScreen();
      expect(screen.getByText(label)).toBeOnTheScreen();
    }
  });

  it("puts the buttons two to a row, in the order given", async () => {
    await render(<ProviderButtons label="Or" providers={PROVIDERS} onSelect={jest.fn()} testID="providers" />);

    expect(rowsOnScreen()).toStrictEqual([
      ["Google", "Apple"],
      ["Microsoft", "GitHub"],
      ["Facebook", "X"],
    ]);
  });

  it("gives a lone last provider the whole row", async () => {
    await render(<ProviderButtons label="Or" providers={PROVIDERS.slice(0, 3)} onSelect={jest.fn()} testID="providers" />);

    expect(rowsOnScreen()).toStrictEqual([["Google", "Apple"], ["Microsoft"]]);
    expect(screen.getByRole("button", { name: "Microsoft" })).toHaveProp("className", expect.stringContaining("flex-1"));
  });

  it("splits any list into rows of two", () => {
    expect(providerRows([])).toStrictEqual([]);
    expect(providerRows([1])).toStrictEqual([[1]]);
    expect(providerRows([1, 2, 3, 4, 5])).toStrictEqual([[1, 2], [3, 4], [5]]);
  });

  it("shows each provider's logo beside its name, as outline buttons", async () => {
    await render(<ProviderButtons label="Or" providers={PROVIDERS} onSelect={jest.fn()} testID="providers" />);

    const google = screen.getByTestId("providers-google");
    expect(google).toHaveProp("className", expect.stringContaining("border-input"));
    const logos = google.queryAll((instance): boolean => instance.props.d !== undefined);
    expect(logos.map((path): string => String(path.props.d))).toStrictEqual(["M0 0h24v24H0z"]);
  });

  it("tells the caller which provider was pressed", async () => {
    const onSelect = jest.fn<undefined, [ProviderId]>();
    await render(<ProviderButtons label="Or" providers={PROVIDERS} onSelect={onSelect} />);

    await fireEvent.press(screen.getByRole("button", { name: "GitHub" }));
    expect(onSelect).toHaveBeenCalledWith("github");
  });

  it("shows a spinner on the provider under way and makes the others wait", async () => {
    const onSelect = jest.fn<undefined, [ProviderId]>();
    await render(<ProviderButtons label="Or" providers={PROVIDERS} onSelect={onSelect} pendingId="apple" testID="providers" />);

    const apple = screen.getByRole("button", { name: "Apple" });
    expect(apple).toBeBusy();
    expect(apple).toBeDisabled();
    expect(screen.getByTestId("providers-apple").queryAll((instance): boolean => instance.props.d !== undefined)).toHaveLength(0);
    for (const label of LABELS.filter((name) => name !== "Apple")) {
      expect(screen.getByRole("button", { name: label })).toBeDisabled();
    }
    await fireEvent.press(screen.getByRole("button", { name: "Google" }));
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("turns every button off while disabled", async () => {
    await render(<ProviderButtons label="Or" providers={PROVIDERS} onSelect={jest.fn()} disabled />);

    for (const label of LABELS) {
      expect(screen.getByRole("button", { name: label })).toBeDisabled();
    }
  });

  it("is ready to press when nothing is under way", async () => {
    await render(<ProviderButtons label="Or" providers={PROVIDERS} onSelect={jest.fn()} pendingId={null} />);

    for (const label of LABELS) {
      expect(screen.getByRole("button", { name: label })).toBeEnabled();
    }
  });

  it("merges the caller's className last, forwards its ref, and names no buttons without a test ID", async () => {
    const ref = React.createRef<ViewInstance>();
    await render(<ProviderButtons ref={ref} label="Or" providers={PROVIDERS} onSelect={jest.fn()} className="mt-2 gap-6" />);

    expect(screen.getByRole("button", { name: "Google" })).not.toHaveProp("testID", expect.anything());
    expect(ref.current).not.toBeNull();

    await render(
      <ProviderButtons label="Or" providers={PROVIDERS} onSelect={jest.fn()} className="mt-2 gap-6" testID="providers" />,
    );
    const className = String(screen.getByTestId("providers").props.className);
    expect(className).toContain("mt-2");
    expect(className).toContain("gap-6");
    expect(className).not.toContain("gap-4");
  });
});
