import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuIndicator,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@repo/ui/components/navigation-menu";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const Nav = () => (
  <NavigationMenu>
    <NavigationMenuList>
      <NavigationMenuItem>
        <NavigationMenuTrigger>Products</NavigationMenuTrigger>
        <NavigationMenuContent>
          <NavigationMenuLink href="/editor">Editor</NavigationMenuLink>
        </NavigationMenuContent>
      </NavigationMenuItem>
      <NavigationMenuItem>
        <NavigationMenuLink href="/pricing" active>
          Pricing
        </NavigationMenuLink>
      </NavigationMenuItem>
    </NavigationMenuList>
  </NavigationMenu>
);

describe("NavigationMenu", () => {
  it("is a navigation landmark with the current page marked", () => {
    render(<Nav />);

    expect(screen.getByRole("navigation")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pricing" })).toHaveAttribute("href", "/pricing");
    expect(screen.getByRole("link", { name: "Pricing" })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("link", { name: "Editor" })).not.toBeInTheDocument();
  });

  it("reveals its links when the trigger is clicked", async () => {
    render(<Nav />);
    const trigger = screen.getByRole("button", { name: "Products" });

    await userEvent.click(trigger);

    expect(await screen.findByRole("link", { name: "Editor" })).toHaveAttribute("href", "/editor");
    expect(trigger).toHaveAttribute("aria-expanded", "true");
  });

  it("closes on Escape", async () => {
    render(<Nav />);
    const trigger = screen.getByRole("button", { name: "Products" });

    await userEvent.click(trigger);
    await screen.findByRole("link", { name: "Editor" });
    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(trigger).toHaveAttribute("aria-expanded", "false"));
  });

  it("can mark a trigger with an indicator", () => {
    const { container } = render(
      <NavigationMenu>
        <NavigationMenuList>
          <NavigationMenuItem>
            <NavigationMenuTrigger>Docs</NavigationMenuTrigger>
            <NavigationMenuIndicator />
          </NavigationMenuItem>
        </NavigationMenuList>
      </NavigationMenu>,
    );

    expect(container.querySelector('[data-slot="navigation-menu-indicator"]')).toBeInTheDocument();
  });
});
