import {
  Sidebar,
  SidebarContent,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@repo/ui/components/sidebar";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { JSX } from "react";

const State = (): JSX.Element => {
  const { state, openMobile } = useSidebar();
  return (
    <output>
      {state} {openMobile ? "mobile-open" : "mobile-closed"}
    </output>
  );
};

type AppProps = {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
};

const App = (props: AppProps): JSX.Element => (
  <SidebarProvider {...props}>
    <Sidebar collapsible="icon">
      <SidebarContent>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton isActive tooltip="Home page">
              Home
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
    <SidebarTrigger />
    <State />
  </SidebarProvider>
);

// The trigger and the rail share a name; only the trigger is in the tab order.
const trigger = (): HTMLElement => {
  const found = screen
    .getAllByRole("button", { name: "Toggle sidebar" })
    .find((button) => button.getAttribute("data-slot") === "sidebar-trigger");
  if (!found) throw new Error("No sidebar trigger");
  return found;
};

const width = window.innerWidth;

afterEach(() => {
  window.innerWidth = width;
  document.cookie = "sidebar_state=; max-age=0; path=/";
});

describe("Sidebar", () => {
  it("toggles from the trigger and remembers the choice in a cookie", async () => {
    render(<App />);
    expect(screen.getByRole("status")).toHaveTextContent("expanded");

    await userEvent.click(trigger());

    expect(screen.getByRole("status")).toHaveTextContent("collapsed");
    expect(document.cookie).toContain("sidebar_state=false");

    await userEvent.click(trigger());
    expect(screen.getByRole("status")).toHaveTextContent("expanded");
    expect(document.cookie).toContain("sidebar_state=true");
  });

  it.each(["{Control>}b{/Control}", "{Meta>}b{/Meta}"])("toggles with %s", async (shortcut) => {
    render(<App />);

    await userEvent.keyboard(shortcut);

    expect(screen.getByRole("status")).toHaveTextContent("collapsed");
  });

  it("ignores a plain b keypress", async () => {
    render(<App />);

    await userEvent.keyboard("b");

    expect(screen.getByRole("status")).toHaveTextContent("expanded");
  });

  it("toggles from the rail", async () => {
    render(<App defaultOpen={false} />);

    await userEvent.click(screen.getByTitle("Toggle sidebar"));

    expect(screen.getByRole("status")).toHaveTextContent("expanded");
  });

  it("leaves a controlled sidebar to its owner", async () => {
    const onOpenChange = vi.fn();
    render(<App open onOpenChange={onOpenChange} />);

    await userEvent.click(trigger());

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.getByRole("status")).toHaveTextContent("expanded");
  });

  it("marks the active menu button", () => {
    render(<App />);

    expect(screen.getByRole("button", { name: "Home" })).toHaveAttribute("data-active");
  });

  it("shows the tooltip of a collapsed menu button on focus", async () => {
    render(<App defaultOpen={false} />);

    await userEvent.tab();

    expect(await screen.findByText("Home page")).toBeVisible();
  });

  it("opens as a dialog on small screens", async () => {
    window.innerWidth = 500;
    render(<App />);
    expect(screen.queryByRole("button", { name: "Home" })).not.toBeInTheDocument();

    await userEvent.click(trigger());

    expect(await screen.findByRole("dialog", { name: "Sidebar" })).toContainElement(screen.getByRole("button", { name: "Home" }));
  });

  it("refuses to work outside its provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => render(<SidebarTrigger />)).toThrow("useSidebarControls must be used within a SidebarProvider.");

    vi.restoreAllMocks();
  });

  it("draws a skeleton row at the asked width, the same on every render", () => {
    render(
      <SidebarProvider>
        <SidebarMenuSkeleton title="loading" textWidthPercent={55} />
        <SidebarMenuSkeleton title="default" />
      </SidebarProvider>,
    );
    const widthOf = (title: string): string =>
      screen.getByTitle(title).querySelector<HTMLElement>('[data-sidebar="menu-skeleton-text"]')?.style.cssText ?? "";

    expect(widthOf("loading")).toContain("--skeleton-width: 55%");
    expect(widthOf("default")).toContain("--skeleton-width: 70%");
  });

  it("takes the tooltip's text as well as its props", async () => {
    render(
      <SidebarProvider defaultOpen={false}>
        <SidebarMenuButton tooltip="All settings">Settings</SidebarMenuButton>
      </SidebarProvider>,
    );

    await userEvent.tab();

    expect(await screen.findByText("All settings")).toBeVisible();
  });

  it("reports the trigger click and takes a new open value directly", async () => {
    const onClick = vi.fn();
    const onOpenChange = vi.fn();
    const Close = (): JSX.Element => {
      const { setOpen } = useSidebar();
      return (
        <button type="button" onClick={() => setOpen(false)}>
          close
        </button>
      );
    };
    render(
      <SidebarProvider onOpenChange={onOpenChange}>
        <SidebarTrigger onClick={onClick} />
        <Close />
        <SidebarInset>page</SidebarInset>
      </SidebarProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    await userEvent.click(screen.getByRole("button", { name: "close" }));

    expect(onClick).toHaveBeenCalledOnce();
    expect(onOpenChange.mock.calls).toEqual([[false], [false]]);
    expect(screen.getByText("page").tagName).toBe("DIV");
  });

  it("starts as it was left, from the stored state", () => {
    document.cookie = "sidebar_state=false; path=/";

    render(<App />);

    expect(screen.getByRole("status")).toHaveTextContent("collapsed");
  });
});

describe("Sidebar off-canvas variants", () => {
  it.each<["sidebar" | "floating" | "inset", string]>([
    ["sidebar", "group-data-[side=left]:border-e"],
    ["floating", "p-2"],
    ["inset", "p-2"],
  ])("frames the %s variant and leaves its width to the spring", (variant, frame) => {
    const { container } = render(
      <SidebarProvider>
        <Sidebar variant={variant} side="right">
          x
        </Sidebar>
      </SidebarProvider>,
    );

    expect(container.querySelector('[data-slot="sidebar-container"]')).toHaveClass(frame);
    expect(container.querySelector('[data-slot="sidebar-gap"]')?.className).not.toContain("w-(--sidebar-width)");
  });
});
