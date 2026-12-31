import { act, fireEvent, render, screen } from "@testing-library/react";
import { toast, Toaster } from "sonner";

import { example } from "./examples-e1.fixtures";

const setup = (name: string): void => {
  const Example = example(name);
  render(
    <>
      <Example />
      <Toaster visibleToasts={9} />
    </>,
  );
};

const advance = (ms: number): Promise<void> =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

const press = async (name: string | RegExp): Promise<void> => {
  fireEvent.click(screen.getByRole("button", { name }));
  // sonner publishes and mounts a toast on a later tick.
  await advance(20);
};

const gone = async (text: string | RegExp): Promise<void> => {
  // Long enough for the exit animation, shorter than any auto close.
  await advance(500);
  expect(screen.queryByText(text)).not.toBeInTheDocument();
};

const toasted = (text: string | RegExp): void => {
  expect(screen.getByText(text)).toBeInTheDocument();
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(async () => {
  // sonner keeps its toasts in a module-wide store.
  toast.dismiss();
  await advance(1000);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("sonner examples", () => {
  it.each<[string, [string | RegExp, string | RegExp][]]>([
    ["c-sonner-1", [["Show Toast", "Event has been created"]]],
    ["c-sonner-2", [["Show Toast with Description", "Event has been created"]]],
    [
      "c-sonner-3",
      ["Top Left", "Top Center", "Top Right", "Bottom Left", "Bottom Center", "Bottom Right"].map((label) => [
        label,
        "Notification appears in the " + label.toLowerCase() + ".",
      ]),
    ],
    [
      "c-sonner-4",
      [
        ["Default", "Default notification"],
        ["Success", "Operation completed"],
        ["Error", "Operation failed"],
        ["Warning", "Proceed with caution"],
        ["Info", "System update available"],
        ["Loading", "Processing..."],
      ],
    ],
    [
      "c-sonner-5",
      [
        [/2s/, "Quick notice"],
        [/5s/, "Standard notice"],
        [/10s/, "Extended notice"],
        ["Persistent", "Persistent notice"],
      ],
    ],
    ["c-sonner-18", [["Toast with Close Button", "File uploaded successfully"]]],
    [
      "c-sonner-19",
      [
        ["Send Icon", "Message sent"],
        ["Download Icon", "Download complete"],
        ["Bookmark Icon", "Bookmark added"],
      ],
    ],
  ])("%s raises its toasts", async (name, cases) => {
    setup(name);
    for (const [button, message] of cases) {
      expect(screen.queryByText(message)).not.toBeInTheDocument();
      await press(button);
      toasted(message);
    }
  });

  it.each([
    ["c-sonner-6", "Toast with Action", "Undo", "Action undone"],
    ["c-sonner-8", "Confirm Action", "Delete", "Item deleted"],
  ])("%s runs the action from the toast", async (name, open, action, result) => {
    setup(name);
    await press(open);
    await press(action);
    toasted(result);
  });

  it("c-sonner-8 closes on cancel without deleting", async () => {
    setup("c-sonner-8");
    await press("Confirm Action");
    await press("Cancel");
    await gone("Confirm deletion");
    expect(screen.queryByText("Item deleted")).not.toBeInTheDocument();
  });

  it.each([
    ["c-sonner-9", "User Message Toast", "Alex Johnson", ["Dismiss", "Reply"]],
    ["c-sonner-11", "Deployment Toast", "Deployment Successful", ["View Logs", "Open Site"]],
    ["c-sonner-12", "Accent Border Toast", "New Version Available", ["Later", "Update Now"]],
    ["c-sonner-13", "Invert Success Toast", "Payment Successful", ["View Receipt"]],
    ["c-sonner-14", "Invert Error Toast", "Build Failed", ["View Logs", "Retry Build"]],
    ["c-sonner-15", "Invert Invite Toast", "Sarah Chen", ["Decline", "Accept"]],
    ["c-sonner-17", "PR Merge Toast", "Pull Request #284", ["View"]],
    ["c-sonner-20", "Integration Toast", "Integration Connected", ["Configure", "Open Dashboard"]],
  ])("%s dismisses its custom toast from every button", async (name, open, title, buttons) => {
    setup(name);
    for (const button of buttons) {
      await press(open);
      expect(screen.getByRole("button", { name: button })).toBeInTheDocument();
      await press(button);
      await advance(500);
      expect(screen.queryByRole("button", { name: button })).not.toBeInTheDocument();
      expect(screen.queryByText(title)).not.toBeInTheDocument();
    }
  });

  it("c-sonner-17 confirms the merge", async () => {
    setup("c-sonner-17");
    await press("PR Merge Toast");
    await press("Merge");
    toasted("Merged successfully");
  });

  it("c-sonner-16 extends the session from the warning", async () => {
    setup("c-sonner-16");
    await press("Invert Warning Toast");
    await press("Extend Session");
    toasted("Session extended");
    await gone("Your session will expire in 5 minutes due to inactivity.");
  });

  it("c-sonner-7 reports the deployment when it resolves", async () => {
    setup("c-sonner-7");
    await press("Deploy");
    toasted("Deploying to production...");
    await advance(2100);
    toasted("Deployed to production successfully");
  });

  it("c-sonner-10 fills the upload bar and then lets the toast go", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    setup("c-sonner-10");
    await press("Upload Toast");
    toasted(/Uploading... 0%/);
    await advance(500);
    toasted(/Uploading... 19%/);
    await advance(2500);
    toasted(/Complete/);
    await advance(4000);
    expect(screen.queryByText("report-q4-2025.pdf")).not.toBeInTheDocument();
    const updates = vi.spyOn(toast, "custom");
    await advance(5000);
    expect(updates).not.toHaveBeenCalled();
  });

  it("c-sonner-10 leaves no timer behind when two uploads overlap", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    setup("c-sonner-10");
    await press("Upload Toast");
    await press("Upload Toast");
    await advance(3100);
    await advance(8000);
    expect(screen.queryByText("report-q4-2025.pdf")).not.toBeInTheDocument();
    const updates = vi.spyOn(toast, "custom");
    await advance(5000);
    expect(updates).not.toHaveBeenCalled();
  });

  it("c-sonner-21 walks one toast through the upload", async () => {
    setup("c-sonner-21");
    await press("Updatable Toast");
    toasted("Preparing upload...");
    await advance(1000);
    toasted("Uploading files... 30%");
    await advance(1000);
    toasted("Uploading files... 70%");
    await advance(1000);
    toasted("Upload complete!");
    expect(screen.queryByText(/Uploading files/)).not.toBeInTheDocument();
  });
});
