import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@repo/ui/components/sheet";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

type PanelProps = {
  side?: "left" | "top";
  showCloseButton?: boolean;
  onOpenChange?: (open: boolean) => void;
};

const Panel = ({ side, showCloseButton, onOpenChange }: PanelProps) => (
  <Sheet onOpenChange={(open) => onOpenChange?.(open)}>
    <SheetTrigger>Edit profile</SheetTrigger>
    <SheetContent side={side} showCloseButton={showCloseButton}>
      <SheetHeader>
        <SheetTitle>Profile</SheetTitle>
        <SheetDescription>Change your details.</SheetDescription>
      </SheetHeader>
      <SheetFooter>
        <SheetClose>Cancel</SheetClose>
      </SheetFooter>
    </SheetContent>
  </Sheet>
);

const open = async () => {
  await userEvent.click(screen.getByRole("button", { name: "Edit profile" }));
  return screen.findByRole("dialog", { name: "Profile" });
};

describe("Sheet", () => {
  it("opens a described dialog on the right by default", async () => {
    render(<Panel />);

    const dialog = await open();

    expect(dialog).toHaveAccessibleDescription("Change your details.");
    expect(dialog).toHaveAttribute("data-side", "right");
  });

  it.each<"left" | "top">(["left", "top"])("can slide in from the %s", async (side) => {
    render(<Panel side={side} />);

    expect(await open()).toHaveAttribute("data-side", side);
  });

  it.each(["Close", "Cancel"])("closes from the %s button", async (name) => {
    const onOpenChange = vi.fn();
    render(<Panel onOpenChange={onOpenChange} />);
    await open();

    await userEvent.click(screen.getByRole("button", { name }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("closes on Escape", async () => {
    render(<Panel />);
    await open();

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("can omit the built-in close button", async () => {
    render(<Panel showCloseButton={false} />);

    await open();

    expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument();
  });
});
