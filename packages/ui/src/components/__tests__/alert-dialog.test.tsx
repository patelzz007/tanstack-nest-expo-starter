import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@repo/ui/components/alert-dialog";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";

const Confirm = ({ onDelete, onOpenChange }: { onDelete?: () => void; onOpenChange?: (open: boolean) => void }) => (
  <AlertDialog onOpenChange={onOpenChange}>
    <AlertDialogTrigger>Delete project</AlertDialogTrigger>
    <AlertDialogContent size="sm">
      <AlertDialogTitle>Delete this project?</AlertDialogTitle>
      <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction onClick={onDelete}>Delete</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);

const open = async () => userEvent.click(screen.getByRole("button", { name: "Delete project" }));

describe("AlertDialog", () => {
  it("opens a named and described alertdialog", async () => {
    render(<Confirm />);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

    await open();

    const dialog = screen.getByRole("alertdialog", { name: "Delete this project?" });
    expect(dialog).toHaveAccessibleDescription("This cannot be undone.");
    expect(dialog).toHaveClass("max-w-sm");
  });

  it("closes on Cancel without running the action", async () => {
    const onDelete = vi.fn();
    const onOpenChange = vi.fn();
    render(<Confirm onDelete={onDelete} onOpenChange={onOpenChange} />);
    await open();

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(onOpenChange.mock.lastCall?.at(0)).toBe(false);
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("runs the action handler", async () => {
    const onDelete = vi.fn();
    render(<Confirm onDelete={onDelete} />);
    await open();

    await userEvent.click(screen.getByRole("button", { name: "Delete" }));

    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("closes on Escape and returns focus to the trigger", async () => {
    render(<Confirm />);
    await open();

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("button", { name: "Delete project" })).toHaveFocus());
  });
});

describe("AlertDialog layout parts", () => {
  it("groups media, text and actions, forwarding props", async () => {
    render(
      <AlertDialog defaultOpen>
        <AlertDialogContent>
          <AlertDialogHeader data-testid="header" className="custom">
            <AlertDialogMedia>!</AlertDialogMedia>
            <AlertDialogTitle>Leave?</AlertDialogTitle>
            <AlertDialogDescription>Unsaved work is lost.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter data-testid="footer">
            <AlertDialogCancel>Stay</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>,
    );

    const dialog = await screen.findByRole("alertdialog", { name: "Leave?" });

    expect(dialog).toHaveClass("sm:max-w-lg");
    expect(screen.getByTestId("header")).toHaveClass("custom");
    expect(screen.getByText("!")).toHaveAttribute("data-slot", "alert-dialog-media");
    expect(screen.getByTestId("footer")).toContainElement(screen.getByRole("button", { name: "Stay" }));
  });
});

describe("AlertDialog behaviour around the guards", () => {
  it("counts a dismiss when it closes", async () => {
    const onDismiss = vi.fn();
    render(
      <AlertDialog defaultOpen onDismiss={onDismiss}>
        <AlertDialogContent severity="critical">
          <AlertDialogTitle>Leave?</AlertDialogTitle>
        </AlertDialogContent>
      </AlertDialog>,
    );

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(1));
  });

  it("starts the countdown when the dialog opens, and again when it reopens", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    const Delayed = ({ open: isOpen }: { readonly open: boolean }) => (
      <AlertDialog open={isOpen}>
        <AlertDialogContent delaySeconds={2}>
          <AlertDialogTitle>Delete?</AlertDialogTitle>
        </AlertDialogContent>
      </AlertDialog>
    );
    const countdown = (): string | undefined => document.querySelector('[data-slot="alert-dialog-countdown"]')?.textContent;
    const { rerender } = render(<Delayed open={false} />);
    act(() => {
      vi.advanceTimersByTime(5000);
    });

    rerender(<Delayed open />);
    expect(countdown()).toBe("(2)");
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(countdown()).toBeUndefined();
    rerender(<Delayed open={false} />);
    // The popup leaves after its exit transition, which runs on real timers here.
    await act(() => new Promise<void>((resolve) => void setTimeout(resolve, 50)));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    rerender(<Delayed open />);

    expect(countdown()).toBe("(2)");
    vi.useRealTimers();
  });

  it("words a composed footer's buttons with the content's labels", () => {
    render(
      <AlertDialog open>
        <AlertDialogContent labels={{ confirm: "Buang", loading: "Sebentar" }}>
          <AlertDialogTitle>Padam?</AlertDialogTitle>
          <AlertDialogFooter>
            <AlertDialogAction />
            <AlertDialogAction confirmLoading />
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>,
    );

    expect(screen.getByRole("button", { name: "Buang" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Sebentar" })).toBeDisabled();
  });

  it("forwards the refs of its parts", () => {
    const trigger = React.createRef<HTMLButtonElement>();
    const header = React.createRef<HTMLDivElement>();
    const media = React.createRef<HTMLDivElement>();
    const title = React.createRef<HTMLHeadingElement>();
    const description = React.createRef<HTMLParagraphElement>();
    const footer = React.createRef<HTMLDivElement>();
    render(
      <AlertDialog open>
        <AlertDialogTrigger ref={trigger}>Delete</AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader ref={header}>
            <AlertDialogMedia ref={media} severity="critical" />
            <AlertDialogTitle ref={title}>Delete?</AlertDialogTitle>
            <AlertDialogDescription ref={description}>Forever.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter ref={footer}>
            <span />
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>,
    );

    expect(trigger.current).toHaveTextContent("Delete");
    expect(header.current).toContainElement(title.current);
    expect(media.current?.className).toContain("bg-destructive/10");
    expect(description.current).toHaveTextContent("Forever.");
    expect(footer.current).toHaveAttribute("data-slot", "alert-dialog-footer");
  });
});
