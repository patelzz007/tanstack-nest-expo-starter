import * as CommandPrimitive from "@repo/ui/components/command-primitive";
// The command primitive's quieter paths. The server render draws every part as visible with nothing highlighted.
// With nothing highlighted, ArrowUp starts from the last option and Enter is left alone. A disabled option ignores
// its click and the pointer; a pointer over the highlighted option keeps it; a click the caller cancelled selects
// nothing; with pointer selection off, hovering never moves the highlight.
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as React from "react";
import { renderToString } from "react-dom/server";

function cancel(event: React.MouseEvent<HTMLDivElement>): void {
  event.preventDefault();
}

interface ListProps {
  readonly onSelect?: (value: string) => void;
  readonly disablePointerSelection?: boolean;
  readonly value?: string;
  readonly onValueChange?: (value: string) => void;
}

function List({ onSelect, disablePointerSelection = false, value, onValueChange }: ListProps): React.JSX.Element {
  return (
    <CommandPrimitive.Root
      label="Pages"
      disablePointerSelection={disablePointerSelection}
      value={value}
      onValueChange={onValueChange}
    >
      <CommandPrimitive.Input placeholder="Search" />
      <CommandPrimitive.List>
        <CommandPrimitive.Group heading="Pages">
          <CommandPrimitive.Item value="home" onSelect={onSelect}>
            Home
          </CommandPrimitive.Item>
          <CommandPrimitive.Item value="cancelled" onSelect={onSelect} onClick={cancel}>
            Cancelled
          </CommandPrimitive.Item>
          <CommandPrimitive.Item value="locked" disabled onSelect={onSelect}>
            Locked
          </CommandPrimitive.Item>
          <CommandPrimitive.Item value="last" onSelect={onSelect}>
            Last
          </CommandPrimitive.Item>
        </CommandPrimitive.Group>
        <CommandPrimitive.Separator />
      </CommandPrimitive.List>
    </CommandPrimitive.Root>
  );
}

function option(name: string): HTMLElement {
  return screen.getByRole("option", { name });
}

function input(): HTMLElement {
  return screen.getByRole("combobox", { name: "Pages" });
}

describe("CommandPrimitive edges", () => {
  it("renders every part visible with nothing highlighted on the server", (): void => {
    const html = renderToString(<List />);
    expect(html).toContain("Home");
    expect(html).toContain('role="separator"');
    expect(html).not.toContain('aria-selected="true"');
  });

  it("leaves Enter alone with no listed highlight, starts the arrows from either end, and ignores hover with pointer selection off", (): void => {
    const onSelect = vi.fn<(value: string) => void>();
    const onValueChange = vi.fn<(value: string) => void>();
    // Controlled to a value no option has, so nothing is highlighted.
    render(<List onSelect={onSelect} value="gone" onValueChange={onValueChange} disablePointerSelection />);
    onValueChange.mockClear();
    fireEvent.pointerMove(option("Home"));
    expect(onValueChange).not.toHaveBeenCalled();
    expect(fireEvent.keyDown(input(), { key: "Enter" })).toBe(true);
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.keyDown(input(), { key: "ArrowUp" });
    expect(onValueChange).toHaveBeenLastCalledWith("last");
    fireEvent.keyDown(input(), { key: "ArrowDown" });
    expect(onValueChange).toHaveBeenLastCalledWith("home");
  });

  it("ignores a disabled option and a cancelled click, and keeps a hovered highlight", (): void => {
    const onSelect = vi.fn<(value: string) => void>();
    render(<List onSelect={onSelect} />);
    fireEvent.click(option("Locked"));
    fireEvent.pointerMove(option("Locked"));
    expect(option("Locked").getAttribute("aria-selected")).toBe("false");
    fireEvent.click(option("Cancelled"));
    expect(onSelect).not.toHaveBeenCalled();

    fireEvent.pointerMove(option("Home"));
    fireEvent.pointerMove(option("Home"));
    expect(option("Home").getAttribute("aria-selected")).toBe("true");
  });
});

describe("CommandPrimitive option text", () => {
  it("is matched by its current text when the children change", async () => {
    const onSelect = vi.fn<(value: string) => void>();
    const Renamed = ({ name }: { readonly name: string }): React.JSX.Element => (
      <CommandPrimitive.Root label="Pages">
        <CommandPrimitive.Input />
        <CommandPrimitive.List>
          <CommandPrimitive.Item onSelect={onSelect}>{name}</CommandPrimitive.Item>
        </CommandPrimitive.List>
      </CommandPrimitive.Root>
    );
    const { rerender } = render(<Renamed name="Draft" />);

    rerender(<Renamed name="Published" />);

    await waitFor(() => expect(screen.getByRole("option")).toHaveAttribute("data-value", "Published"));
    fireEvent.click(screen.getByRole("option"));
    expect(onSelect).toHaveBeenLastCalledWith("Published");
  });
});

describe("CommandPrimitive with nothing to move to, or a search it is given", () => {
  const Search = ({
    search,
    onValueChange,
    onKeyDown,
  }: {
    readonly search?: string;
    readonly onValueChange?: (search: string) => void;
    readonly onKeyDown?: (event: React.KeyboardEvent<HTMLInputElement>) => void;
  }): React.JSX.Element => (
    <CommandPrimitive.Root label="Pages">
      <CommandPrimitive.Input value={search} onValueChange={onValueChange} onKeyDown={onKeyDown} />
      <CommandPrimitive.List>
        <CommandPrimitive.Group>
          <CommandPrimitive.Item value="home">Home</CommandPrimitive.Item>
          <CommandPrimitive.Item value="help">Help</CommandPrimitive.Item>
        </CommandPrimitive.Group>
      </CommandPrimitive.List>
    </CommandPrimitive.Root>
  );

  it("filters by a controlled search and reports typing without keeping it", () => {
    const onValueChange = vi.fn<(search: string) => void>();
    render(<Search search="help" onValueChange={onValueChange} />);

    fireEvent.change(input(), { target: { value: "home" } });

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith("home");
    expect(input()).toHaveValue("help");
    expect(screen.getAllByRole("option")).toHaveLength(1);
  });

  it("does nothing with an arrow key when no option is listed, or when the caller handled it", () => {
    const { unmount } = render(<Search search="zebra" />);
    fireEvent.keyDown(input(), { key: "ArrowDown" });
    expect(input().getAttribute("aria-activedescendant")).toBeNull();
    unmount();

    render(<Search onKeyDown={(event) => event.preventDefault()} />);
    fireEvent.keyDown(input(), { key: "ArrowDown" });
    expect(option("Home")).toHaveAttribute("aria-selected", "true");
  });

  it("names a group by its heading only when it has one", () => {
    render(<Search />);

    expect(screen.getByRole("group")).not.toHaveAttribute("aria-labelledby");
  });
});

describe("CommandPrimitive without a list label", () => {
  it("leaves naming to the input, and other keys to the browser", () => {
    render(
      <CommandPrimitive.Root>
        <CommandPrimitive.Input aria-label="Find" />
        <CommandPrimitive.List>
          <CommandPrimitive.Item value="home">Home</CommandPrimitive.Item>
        </CommandPrimitive.List>
      </CommandPrimitive.Root>,
    );
    const box = screen.getByRole("combobox", { name: "Find" });

    expect(fireEvent.keyDown(box, { key: "a" })).toBe(true);
    expect(screen.getByRole("listbox")).not.toHaveAttribute("aria-label");
  });
});
