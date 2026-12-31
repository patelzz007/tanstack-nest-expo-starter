import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerClear,
  ColorPickerInput,
  ColorPickerSwatchItem,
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

const hidden = (): HTMLInputElement => {
  const field = document.querySelector<HTMLInputElement>('[data-slot="color-picker-field"]');
  if (!field) throw new Error("no hidden field");
  return field;
};

const pick = (): boolean => fireEvent.click(screen.getByRole("option"));

/** A form reset restores a task later, so the clock is moved past it. */
const reset = (form: HTMLFormElement): void => {
  act(() => {
    form.reset();
    vi.runAllTimers();
  });
};

afterEach(() => {
  vi.useRealTimers();
});

describe("ColorPicker state", () => {
  it("follows a controlled value", () => {
    const onValueChange = vi.fn();
    const { rerender } = render(
      <Root value="#000000" onValueChange={onValueChange}>
        <ColorPickerValue />
        <ColorPickerSwatchItem value="#ffffff" label="white" />
      </Root>,
    );

    pick();
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith("#ffffff");
    rerender(
      <Root value="#abcdef">
        <ColorPickerValue />
      </Root>,
    );

    expect(screen.getByText("#ABCDEF")).toBeInTheDocument();
  });

  it("emits nothing for the same color written another way", () => {
    const onValueChange = vi.fn();
    render(
      <Root defaultValue="#FF0000" onValueChange={onValueChange}>
        <ColorPickerSwatchItem value="red" label="red" />
      </Root>,
    );

    pick();

    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("drops the opacity of a value unless it takes alpha", () => {
    const { rerender } = render(
      <Root defaultValue="#ff000080">
        <ColorPickerValue />
      </Root>,
    );
    expect(screen.getByText("#FF0000")).toBeInTheDocument();
    rerender(
      <Root alpha defaultValue="#ff000080">
        <ColorPickerValue />
      </Root>,
    );

    expect(screen.getByText("#FF000080")).toBeInTheDocument();
  });

  it("does not open while disabled, and leaves a controlled open state to the caller", () => {
    const onOpenChange = vi.fn();
    const { rerender } = render(
      <Root disabled onOpenChange={onOpenChange}>
        <ColorPickerInput />
      </Root>,
    );
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "ArrowDown", altKey: true });
    expect(onOpenChange).not.toHaveBeenCalled();
    rerender(
      <Root open={false} onOpenChange={onOpenChange}>
        <ColorPickerTrigger />
      </Root>,
    );

    fireEvent.click(screen.getByRole("button"));

    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders a default trigger with its class and placeholder", () => {
    render(<ColorPicker className="wide" placeholder="Pick" />);

    expect(screen.getByRole("button")).toHaveClass("wide");
    expect(screen.getByRole("button")).toHaveTextContent("Pick");
  });
});

describe("ColorPicker in a form", () => {
  it("holds the value in a hidden field that only the picker changes", () => {
    render(
      <Root name="fill" form="elsewhere" required>
        <ColorPickerSwatchItem value="#ff0000" label="red" />
      </Root>,
    );
    expect(hidden()).toBeRequired();

    fireEvent.change(hidden(), { target: { value: "typed" } });
    expect(hidden()).toHaveValue("");
    pick();

    expect(hidden()).toHaveValue("#ff0000");
    expect(hidden()).toHaveAttribute("form", "elsewhere");
  });

  it("is not required while read-only", () => {
    render(<Root required readOnly />);

    expect(hidden()).not.toBeRequired();
  });

  it("hands its input to an object or callback ref", () => {
    const object = createRef<HTMLInputElement>();
    const callback = vi.fn();
    const { rerender } = render(<Root name="fill" inputRef={object} />);
    expect(object.current).toBe(hidden());
    rerender(<Root name="fill" inputRef={callback} />);

    expect(callback).toHaveBeenLastCalledWith(hidden());
  });

  it("passes focus from a failed required check to the trigger", () => {
    render(<Root required />);

    act(() => hidden().focus());

    expect(screen.getByRole("button")).toHaveFocus();
  });

  it("passes it to the area when there is no trigger or input", () => {
    render(
      <Root required>
        <ColorPickerArea />
      </Root>,
    );

    act(() => hidden().focus());

    expect(screen.getByRole("slider")).toHaveFocus();
  });

  it("gives focus up when there is no control to take it", () => {
    render(<Root required>nothing</Root>);

    act(() => hidden().focus());

    expect(document.body).toHaveFocus();
  });

  it("restores its default when its own form resets", () => {
    vi.useFakeTimers();
    const onValueChange = vi.fn();
    render(
      <>
        <form aria-label="mine">
          <Root name="fill" defaultValue="#000000" onValueChange={onValueChange}>
            <ColorPickerSwatchItem value="#ff0000" label="red" />
          </Root>
        </form>
        <form aria-label="other" />
      </>,
    );
    pick();

    reset(screen.getByRole<HTMLFormElement>("form", { name: "other" }));
    expect(hidden()).toHaveValue("#ff0000");
    reset(screen.getByRole<HTMLFormElement>("form", { name: "mine" }));

    expect(hidden()).toHaveValue("#000000");
    expect(onValueChange).toHaveBeenLastCalledWith("#000000");
  });

  it("keeps the value when the reset is cancelled or it unmounts first", () => {
    vi.useFakeTimers();
    const onValueChange = vi.fn();
    const { rerender } = render(
      <form aria-label="mine" onReset={(event) => event.preventDefault()}>
        <Root name="fill" onValueChange={onValueChange}>
          <ColorPickerClear />
        </Root>
      </form>,
    );
    const form = screen.getByRole<HTMLFormElement>("form");
    reset(form);
    expect(onValueChange).not.toHaveBeenCalled();
    rerender(
      <form aria-label="mine">
        <Root name="fill" defaultValue="#000000" onValueChange={onValueChange}>
          <ColorPickerClear />
        </Root>
      </form>,
    );
    fireEvent.reset(screen.getByRole("form"));

    rerender(<form aria-label="mine" />);
    act(() => {
      vi.runAllTimers();
    });

    expect(onValueChange).not.toHaveBeenCalled();
  });
});
