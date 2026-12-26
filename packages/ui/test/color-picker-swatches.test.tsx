import {
  ColorPicker,
  ColorPickerPanel,
  ColorPickerSwatch,
  ColorPickerSwatchItem,
  ColorPickerSwatches,
  ColorPickerTrigger,
  ColorPickerValue,
  type ColorPickerProps,
} from "@repo/ui/components/color-picker";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRef, type JSX } from "react";

const Root = ({ children, ...props }: ColorPickerProps): JSX.Element => (
  <ColorPicker aria-label="Fill" {...props}>
    {children}
  </ColorPicker>
);

const press = (element: Element, key: string, init: KeyboardEventInit = {}): boolean =>
  fireEvent.keyDown(element, { key, ...init });

const list = (): HTMLElement => screen.getByRole("listbox");

const option = (name: string): HTMLElement => screen.getByRole("option", { name });

const colors = [
  { value: "#ff0000", label: "one" },
  { value: "#00ff00", label: "two" },
  { value: "nope", label: "broken" },
  { value: "#0000ff", label: "three" },
];

const active = (): string | null => {
  const id = list().getAttribute("aria-activedescendant");
  return id ? (document.getElementById(id)?.getAttribute("aria-label") ?? null) : null;
};

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "clipboard");
});

describe("ColorPickerSwatches", () => {
  it("moves through the usable swatches with the keyboard and picks one", () => {
    const onValueChange = vi.fn();
    render(
      <Root onValueChange={onValueChange}>
        <ColorPickerSwatches colors={colors} />
      </Root>,
    );

    const steps: [string, string][] = [
      ["ArrowRight", "one"],
      ["ArrowRight", "two"],
      ["ArrowDown", "three"],
      ["ArrowRight", "three"],
      ["ArrowLeft", "two"],
      ["ArrowUp", "one"],
      ["End", "three"],
      ["Home", "one"],
    ];
    for (const [key, expected] of steps) {
      press(list(), key);
      expect(active()).toBe(expected);
    }
    press(list(), "a");
    press(list(), " ");
    press(list(), "End");
    press(list(), "Enter");

    expect(onValueChange.mock.calls).toEqual([["#ff0000"], ["#0000ff"]]);
  });

  it("mirrors left and right when written right to left", () => {
    render(
      <Root>
        <ColorPickerSwatches colors={colors} style={{ direction: "rtl" }} />
      </Root>,
    );

    press(list(), "Home");
    press(list(), "ArrowLeft");

    expect(active()).toBe("two");
  });

  it("keeps its keyboard working when the caller passes a ref", () => {
    const ref = createRef<HTMLDivElement>();
    render(
      <Root>
        <ColorPickerSwatches ref={ref} colors={colors} />
      </Root>,
    );

    press(list(), "End");

    expect(ref.current).toBe(list());
    expect(active()).toBe("three");
  });

  it("starts from the selected swatch on focus and remembers it", () => {
    const onFocus = vi.fn();
    render(
      <Root defaultValue="#00ff00">
        <ColorPickerSwatches colors={colors} onFocus={onFocus} />
      </Root>,
    );

    act(() => list().focus());
    expect(active()).toBe("two");
    press(list(), "End");
    fireEvent.focus(list());
    fireEvent.focus(option("one"));

    expect(active()).toBe("three");
    expect(onFocus).toHaveBeenCalledTimes(3);
  });

  it("has no active swatch on focus when none is selected", () => {
    render(
      <Root>
        <ColorPickerSwatches colors={["#ff0000"]} />
      </Root>,
    );

    act(() => list().focus());

    expect(list()).toHaveAttribute("data-empty");
    expect(active()).toBeNull();
  });

  it("does nothing when empty, disabled or cancelled", () => {
    const onValueChange = vi.fn();
    const { rerender } = render(
      <Root onValueChange={onValueChange}>
        <ColorPickerSwatches />
      </Root>,
    );
    press(list(), "Home");
    press(list(), "ArrowRight");
    press(list(), "Enter");
    rerender(
      <Root onValueChange={onValueChange}>
        <ColorPickerSwatches colors={colors} onKeyDown={(event) => event.preventDefault()} />
      </Root>,
    );
    press(list(), "Home");
    rerender(
      <Root disabled onValueChange={onValueChange}>
        <ColorPickerSwatches colors={colors} />
      </Root>,
    );
    press(list(), "Home");

    expect(list()).toHaveAttribute("tabindex", "-1");
    expect(active()).toBeNull();
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("copies the value from the list", () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(
      <Root defaultValue="#00ff00">
        <ColorPickerSwatches colors={colors} />
      </Root>,
    );

    press(list(), "c", { metaKey: true });

    expect(writeText).toHaveBeenCalledExactlyOnceWith("#00ff00");
  });

  it("takes its own swatch items as children", () => {
    const onValueChange = vi.fn();
    const onClick = vi.fn();
    render(
      <Root onValueChange={onValueChange}>
        <ColorPickerSwatches shape="circle">
          <ColorPickerSwatchItem value="#ff000080" />
          <ColorPickerSwatchItem value="#00ff00" label="off" disabled />
          <ColorPickerSwatchItem
            value="#0000ff"
            label="kept"
            onClick={(event) => {
              onClick();
              event.preventDefault();
            }}
          />
          <ColorPickerSwatchItem value="bogus" />
        </ColorPickerSwatches>
      </Root>,
    );

    fireEvent.click(option("off"));
    fireEvent.click(option("kept"));
    fireEvent.click(option("bogus"));

    expect(option("off")).toHaveAttribute("aria-disabled", "true");
    expect(option("bogus")).toHaveAttribute("aria-disabled", "true");
    expect(option("vibrant red")).toHaveClass("rounded-full");
    expect(onClick).toHaveBeenCalledOnce();
    expect(onValueChange).not.toHaveBeenCalled();
    fireEvent.click(option("vibrant red"));
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith("#ff0000");
  });

  it("matches translucent swatches when the picker takes alpha", () => {
    render(
      <Root alpha defaultValue="#ff000080">
        <ColorPickerSwatchItem value="#ff000080" label="half" />
        <ColorPickerSwatchItem value="#ff0000" label="full" />
      </Root>,
    );

    expect(option("half")).toHaveAttribute("aria-selected", "true");
    expect(option("full")).toHaveAttribute("aria-selected", "false");
    fireEvent.click(option("full"));
    expect(option("full")).toHaveAttribute("aria-selected", "true");
  });
});

describe("ColorPickerPanel", () => {
  it("shows the opacity slider and the presets it is given", () => {
    render(
      <Root alpha swatches={["#ff0000"]}>
        <ColorPickerPanel />
      </Root>,
    );

    expect(screen.getByRole("slider", { name: "Opacity" })).toBeInTheDocument();
    expect(screen.getAllByRole("option")).toHaveLength(1);
  });

  it("shows no presets for an empty list and takes custom children", () => {
    const { rerender } = render(
      <Root swatches={[]}>
        <ColorPickerPanel />
      </Root>,
    );
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    rerender(
      <>
        <span id="name">Paint</span>
        <ColorPicker disabled aria-labelledby="name">
          <ColorPickerPanel>mine</ColorPickerPanel>
        </ColorPicker>
      </>,
    );

    const panel = screen.getByRole("group", { name: "Paint" });
    expect(panel).toHaveTextContent("mine");
    expect(panel).toHaveAttribute("data-disabled");
  });

  it("falls back to the panel label when the picker has none", () => {
    render(
      <ColorPicker>
        <ColorPickerPanel />
      </ColorPicker>,
    );

    expect(screen.getByRole("group", { name: "Choose color" })).toBeInTheDocument();
  });
});

describe("ColorPickerSwatch and ColorPickerValue", () => {
  it("works outside a picker", () => {
    render(
      <>
        <ColorPickerSwatch color="#ff0000" aria-label="red chip" />
        <span id="name">half chip</span>
        <ColorPickerSwatch color="#ff000080" shape="circle" aria-labelledby="name" />
        <ColorPickerSwatch />
      </>,
    );
    const half = screen.getByRole("img", { name: "half chip" });
    const empty = document.querySelector("[data-empty]");

    expect(screen.getByRole("img", { name: "red chip" }).style.background).toBe("rgb(255, 0, 0)");
    expect(half.style.background).toContain("repeating-conic-gradient");
    expect(half).toHaveClass("rounded-full");
    expect(empty).toHaveAttribute("aria-hidden", "true");
  });

  it("paints a wide-gamut color as OKLCH, so a capable screen shows it", () => {
    render(<ColorPickerSwatch color="oklch(70% 0.4 150)" aria-label="chip" />);

    expect(screen.getByRole("img").style.background).toContain("oklch(0.7 0.4 150)");
  });

  it("shows the value or a placeholder", () => {
    const { rerender } = render(
      <Root>
        <ColorPickerValue placeholder="none yet" />
      </Root>,
    );
    expect(screen.getByText("none yet")).toHaveAttribute("data-placeholder");
    rerender(
      <Root>
        <ColorPickerValue />
      </Root>,
    );
    expect(screen.getByText("Select color")).toBeInTheDocument();
    rerender(
      <Root value="rgb(1 2 3)" format="rgb">
        <ColorPickerValue />
      </Root>,
    );

    expect(screen.getByText("rgb(1 2 3)")).not.toHaveAttribute("data-placeholder");
  });

  it.each([
    ["ColorPickerValue", <ColorPickerValue key="v" />],
    ["ColorPickerTrigger", <ColorPickerTrigger key="t" />],
  ])("%s needs a ColorPicker around it", (name, element) => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => render(element)).toThrow(`${name} must be used within a ColorPicker`);
  });
});
