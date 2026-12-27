import { Pattern as Sidebar1 } from "@repo/ui/components/examples/c-sidebar-1";
import { Pattern as Sidebar3 } from "@repo/ui/components/examples/c-sidebar-3";
import { Pattern as Sidebar5 } from "@repo/ui/components/examples/c-sidebar-5";
import { TooltipProvider } from "@repo/ui/components/tooltip";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { JSX } from "react";

function show(Example: () => JSX.Element): HTMLElement {
  return render(
    <TooltipProvider>
      <Example />
    </TooltipProvider>,
  ).container;
}

function button(name: string | RegExp): HTMLElement {
  return screen.getByRole("button", { name });
}

afterEach(() => {
  vi.useRealTimers();
});

describe("workspace switcher", () => {
  it("moves the sidebar to the chosen workspace", async () => {
    const user = userEvent.setup();
    show(Sidebar1);
    const trigger = button(/ReUI Labs/);

    await user.click(trigger);
    await user.click(await screen.findByRole("menuitem", { name: /Acme Robotics/ }));

    await waitFor(() => expect(trigger).toHaveTextContent("Acme Robotics"));
  });
});

describe("documentation sidebar", () => {
  it("opens and closes sections and page trees", async () => {
    const user = userEvent.setup();
    const container = show(Sidebar3);
    const toggles = (): HTMLElement[] => screen.getAllByRole("button", { expanded: false });
    for (const toggle of toggles()) {
      await user.click(toggle);
    }
    for (const toggle of screen.queryAllByRole("button", { expanded: false })) {
      await user.click(toggle);
    }
    expect(screen.queryAllByRole("button", { expanded: false })).toHaveLength(0);

    for (const toggle of screen.getAllByRole("button", { expanded: true }).toReversed()) {
      await user.click(toggle);
    }
    expect(screen.queryAllByRole("button", { expanded: true })).toHaveLength(0);
    expect(container).not.toHaveTextContent("CSS variables");
  });

  it("filters pages, keeping the children of a matching parent", async () => {
    const user = userEvent.setup();
    const container = show(Sidebar3);
    const search = screen.getByLabelText("Search the documentation");

    await user.type(search, "provider props");
    expect(container).toHaveTextContent("Open state");
    await user.clear(search);
    await user.type(search, "widths");
    expect(container).toHaveTextContent("Provider props");
    expect(container).not.toHaveTextContent("Open state");
    await user.clear(search);
    await user.type(search, "zzz");

    expect(screen.getByText(/No pages match/)).toHaveTextContent("No pages match zzz.");
  });
});

describe("project sidebar", () => {
  it("filters projects and clears the filter", async () => {
    const user = userEvent.setup();
    show(Sidebar5);
    const filter = screen.getByRole("textbox", { name: "Filter projects" });

    await user.type(filter, "zzz{Enter}");
    expect(screen.getByText(/No projects match/)).toHaveTextContent("No projects match zzz.");
    await user.click(button("Clear filter"));

    expect(filter).toHaveValue("");
    expect(screen.getByText("Edge cache")).toBeInTheDocument();
  });

  it("shows skeletons until the latest refresh finishes", () => {
    vi.useFakeTimers();
    show(Sidebar5);
    const wait = (ms: number): void => {
      act(() => {
        vi.advanceTimersByTime(ms);
      });
    };

    fireEvent.click(button("Refresh projects"));
    wait(500);
    fireEvent.click(button("Refresh projects"));
    wait(500);
    expect(screen.queryByText("Edge cache")).not.toBeInTheDocument();
    wait(400);

    expect(screen.getByText("Edge cache")).toBeInTheDocument();
  });

  it("cancels a pending refresh when it unmounts", () => {
    vi.useFakeTimers();
    const { unmount } = render(
      <TooltipProvider>
        <Sidebar5 />
      </TooltipProvider>,
    );
    fireEvent.click(button("Refresh projects"));
    const pending = vi.getTimerCount();

    unmount();

    expect(vi.getTimerCount()).toBeLessThan(pending);
  });
});
