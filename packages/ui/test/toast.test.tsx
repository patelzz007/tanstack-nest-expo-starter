import {
  Toaster,
  ToastCountdownLabel,
  ToastIcon,
  ToastProgress,
  createToastManager,
  createToastMessage,
  toast,
  toastA11yProps,
  toastMessage,
} from "@repo/ui/components/toast";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";

const setup = () => {
  const manager = createToastManager();
  render(<Toaster toastManager={manager} />);
  return manager;
};

describe("Toaster", () => {
  it("shows toasts added through the manager", () => {
    const manager = setup();

    act(() => {
      manager.add({ title: "Saved", description: "All changes are stored." });
    });

    expect(screen.getByRole("dialog", { name: "Saved" })).toHaveAccessibleDescription("All changes are stored.");
  });

  it("dismisses a toast from its close button", async () => {
    const manager = setup();
    act(() => {
      manager.add({ title: "Saved" });
    });

    await userEvent.click(screen.getByLabelText("Close toast"));

    await waitFor(() => expect(screen.queryByText("Saved")).not.toBeInTheDocument());
  });

  it("runs the action of a toast", async () => {
    const manager = setup();
    const onClick = vi.fn();
    act(() => {
      manager.add({ title: "Deleted", actionProps: { children: "Undo", onClick } });
    });

    await userEvent.click(screen.getByText("Undo"));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it.each(["success", "info", "warning", "error", "loading"])("adds an icon to %s toasts", (type) => {
    const manager = setup();

    act(() => {
      manager.add({ title: "Typed", type });
    });

    expect(screen.getByRole("dialog").querySelector('[data-slot="toast-icon"] svg')).toHaveAttribute("aria-hidden", "true");
  });

  it("has no icon for untyped toasts", () => {
    const manager = setup();

    act(() => {
      manager.add({ title: "Plain" });
    });

    expect(screen.getByRole("dialog").querySelector('[data-slot="toast-icon"]')).toBeNull();
  });
});

describe("toast copy, parts and helpers", () => {
  it("words the viewport, the close button and the countdown from labels", () => {
    const manager = createToastManager();
    render(<Toaster toastManager={manager} labels={{ viewport: "Benachrichtigungen", close: "Schließen" }} />);

    act(() => {
      createToastMessage(manager).info({ title: "Gespeichert", timeout: 4000 });
    });

    expect(screen.getByRole("region", { name: "Benachrichtigungen" })).toBeInTheDocument();
    expect(screen.getByLabelText("Schließen")).toBeInTheDocument();
    expect(screen.getByText("Dismisses in 4s")).toBeInTheDocument();
  });

  it("shares one default manager with toastMessage", () => {
    render(<Toaster />);

    act(() => {
      toastMessage.success({ title: "Shared" });
    });
    expect(screen.getByText("Shared")).toBeInTheDocument();
    act(() => {
      toast.close();
    });
  });

  it("clamps a progress bar and forwards the refs of the standalone parts", () => {
    const bar = React.createRef<HTMLDivElement>();
    const label = React.createRef<HTMLSpanElement>();
    const icon = React.createRef<HTMLSpanElement>();
    render(
      <>
        <ToastProgress ref={bar} value={140} />
        <ToastCountdownLabel ref={label} remainingMs={3200} format={(seconds) => `${String(seconds)}s left`} />
        <ToastIcon ref={icon} type="success" />
      </>,
    );

    expect(bar.current).toHaveAttribute("aria-valuenow", "100");
    expect(label.current).toHaveTextContent("4s left");
    expect(icon.current?.querySelector("svg")).not.toBeNull();
  });

  it("announces errors as alerts and the rest as statuses", () => {
    const labels = {
      viewport: "Notifications",
      close: "Close",
      countdown: (seconds: number) => String(seconds),
      errorAnnouncement: "Fehler",
      notificationAnnouncement: "Hinweis",
    };

    expect(toastA11yProps("error", labels)).toStrictEqual({ role: "alert", priority: "high", label: "Fehler" });
    expect(toastA11yProps("info", labels)).toStrictEqual({ role: "status", priority: "low", label: "Hinweis" });
    expect(toastA11yProps("info", labels, "Saved").label).toBe("Saved");
  });
});
