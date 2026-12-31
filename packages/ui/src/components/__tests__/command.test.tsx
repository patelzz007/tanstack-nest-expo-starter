import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandPrimitive,
  CommandSeparator,
  CommandShortcut,
} from "@repo/ui/components/command";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";

const Palette = ({ onSelect }: { onSelect?: (value: string) => void }): React.JSX.Element => (
  <Command label="Commands">
    <CommandInput placeholder="Search" />
    <CommandList>
      <CommandEmpty>No results.</CommandEmpty>
      <CommandGroup heading="Files">
        <CommandItem value="open" onSelect={onSelect}>
          Open file <CommandShortcut>⌘O</CommandShortcut>
        </CommandItem>
        <CommandItem onSelect={onSelect}>Save file</CommandItem>
      </CommandGroup>
      <CommandSeparator />
      <CommandGroup heading="Account">
        <CommandItem keywords={["exit"]} onSelect={onSelect}>
          Log out
        </CommandItem>
      </CommandGroup>
    </CommandList>
  </Command>
);

const search = (text: string): Promise<void> => userEvent.type(screen.getByRole("combobox", { name: "Commands" }), text);

describe("Command", () => {
  it("lists every item under its heading", () => {
    render(<Palette />);

    expect(screen.getAllByRole("option")).toHaveLength(3);
    expect(screen.getByRole("group", { name: "Files" })).toBeInTheDocument();
  });

  it("filters by text and keywords as the user types, hiding the separator", async () => {
    render(<Palette />);
    expect(screen.getByRole("separator")).toBeInTheDocument();

    await search("exit");

    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getByRole("option", { name: /log out/i })).toBeInTheDocument();
    expect(screen.queryByRole("separator")).not.toBeInTheDocument();
  });

  it("runs onSelect from the keyboard and keeps the search text", async () => {
    const onSelect = vi.fn();
    render(<Palette onSelect={onSelect} />);

    await search("open");
    await userEvent.keyboard("{Enter}");

    expect(onSelect).toHaveBeenCalledExactlyOnceWith("open");
    expect(screen.getByRole("combobox")).toHaveValue("open");
  });

  it("shows the empty message when nothing matches", async () => {
    render(<Palette />);

    await search("zzz");

    expect(screen.queryAllByRole("option")).toHaveLength(0);
    expect(screen.getByText("No results.")).toBeInTheDocument();
  });

  it("forwards the root's ref and re-exports the primitive", () => {
    const root = React.createRef<HTMLDivElement>();
    render(<Command ref={root} />);

    expect(root.current).toHaveAttribute("data-slot", "command");
    expect(CommandPrimitive.Root).toBeDefined();
  });
});

describe("CommandDialog", () => {
  it("is named and described by its hidden heading, inside the popup", async () => {
    const popup = React.createRef<HTMLDivElement>();
    render(
      <CommandDialog ref={popup} open title="Jump" description="Go anywhere" showCloseButton>
        body
      </CommandDialog>,
    );

    const dialog = await screen.findByRole("dialog", { name: "Jump" });
    expect(dialog).toHaveAccessibleDescription("Go anywhere");
    expect(popup.current).toBe(dialog);
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });

  it("leaves nothing in the page while closed", () => {
    render(
      <CommandDialog title="Jump" description="Go anywhere">
        body
      </CommandDialog>,
    );

    expect(screen.queryByText("Jump")).not.toBeInTheDocument();
  });
});
