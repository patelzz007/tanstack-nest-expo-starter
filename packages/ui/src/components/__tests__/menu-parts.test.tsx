import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "@repo/ui/components/context-menu";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import {
  Menubar,
  MenubarContent,
  MenubarGroup,
  MenubarItem,
  MenubarLabel,
  MenubarMenu,
  MenubarSeparator,
  MenubarShortcut,
  MenubarTrigger,
} from "@repo/ui/components/menubar";
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@repo/ui/components/navigation-menu";
import { render, screen } from "@testing-library/react";
import * as React from "react";

describe("dropdown menu rows", () => {
  it("highlights with the solid pill by default, or a soft wash when asked", () => {
    render(
      <DropdownMenu open>
        <DropdownMenuContent>
          <DropdownMenuItem>Rename</DropdownMenuItem>
          <DropdownMenuItem highlight="soft">Manage locations</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );

    expect(screen.getByRole("menuitem", { name: "Rename" })).toHaveAttribute("data-highlight", "solid");
    expect(screen.getByRole("menuitem", { name: "Manage locations" })).toHaveAttribute("data-highlight", "soft");
  });

  it("adds a text className to items, checkbox items and radio items", () => {
    render(
      <DropdownMenu open>
        <DropdownMenuContent>
          <DropdownMenuItem className="extra-item">Rename</DropdownMenuItem>
          <DropdownMenuCheckboxItem className="extra-check">Grid</DropdownMenuCheckboxItem>
          <DropdownMenuRadioGroup>
            <DropdownMenuRadioItem value="a" className="extra-radio">
              A
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>,
    );

    expect(screen.getByRole("menuitem")).toHaveClass("extra-item");
    expect(screen.getByRole("menuitemcheckbox")).toHaveClass("extra-check");
    expect(screen.getByRole("menuitemradio")).toHaveClass("extra-radio");
  });

  it("forwards the trigger's and an item's refs", () => {
    const trigger = React.createRef<HTMLButtonElement>();
    const item = React.createRef<HTMLElement>();
    render(
      <DropdownMenu open>
        <DropdownMenuTrigger ref={trigger}>Open</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem ref={item}>Action</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );

    expect(trigger.current).toBeInstanceOf(HTMLButtonElement);
    expect(item.current).toBe(screen.getByRole("menuitem"));
  });
});

describe("context menu parts", () => {
  it("forwards the trigger's and an item's refs and marks a destructive item", () => {
    const trigger = React.createRef<HTMLDivElement>();
    const item = React.createRef<HTMLElement>();
    render(
      <ContextMenu open>
        <ContextMenuTrigger ref={trigger}>Area</ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem ref={item} variant="destructive">
            Delete
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>,
    );

    expect(trigger.current).toHaveTextContent("Area");
    expect(item.current).toBe(screen.getByRole("menuitem"));
    expect(item.current?.className).toContain("text-destructive");
  });
});

describe("menubar and navigation menu parts", () => {
  it("forwards the menubar parts' refs", () => {
    const bar = React.createRef<HTMLDivElement>();
    const content = React.createRef<HTMLDivElement>();
    const group = React.createRef<HTMLDivElement>();
    const label = React.createRef<HTMLDivElement>();
    const separator = React.createRef<HTMLDivElement>();
    const shortcut = React.createRef<HTMLSpanElement>();
    render(
      <Menubar ref={bar}>
        <MenubarMenu open>
          <MenubarTrigger>File</MenubarTrigger>
          <MenubarContent ref={content}>
            <MenubarGroup ref={group}>
              <MenubarLabel ref={label}>Recent</MenubarLabel>
            </MenubarGroup>
            <MenubarSeparator ref={separator} />
            <MenubarItem>
              Save<MenubarShortcut ref={shortcut}>S</MenubarShortcut>
            </MenubarItem>
          </MenubarContent>
        </MenubarMenu>
      </Menubar>,
    );

    expect(bar.current).toBe(screen.getByRole("menubar", { hidden: true }));
    expect(content.current).toBe(screen.getByRole("menu"));
    expect(group.current).toBe(screen.getByRole("group", { name: "Recent" }));
    expect(label.current).toHaveTextContent("Recent");
    expect(separator.current).toBe(screen.getByRole("separator"));
    expect(shortcut.current).toHaveTextContent("S");
  });

  it("forwards the navigation menu parts' refs", () => {
    const root = React.createRef<HTMLElement>();
    const list = React.createRef<HTMLUListElement>();
    const item = React.createRef<HTMLLIElement>();
    const trigger = React.createRef<HTMLButtonElement>();
    const link = React.createRef<HTMLAnchorElement>();
    render(
      <NavigationMenu ref={root}>
        <NavigationMenuList ref={list}>
          <NavigationMenuItem ref={item}>
            <NavigationMenuTrigger ref={trigger}>Products</NavigationMenuTrigger>
          </NavigationMenuItem>
          <NavigationMenuItem>
            <NavigationMenuLink ref={link} href="/docs">
              Docs
            </NavigationMenuLink>
          </NavigationMenuItem>
        </NavigationMenuList>
      </NavigationMenu>,
    );

    expect(root.current).toBe(screen.getByRole("navigation"));
    expect(list.current).toBe(screen.getByRole("list"));
    expect(item.current).toContainElement(trigger.current);
    expect(trigger.current).toBe(screen.getByRole("button", { name: "Products" }));
    expect(link.current).toBe(screen.getByRole("link", { name: "Docs" }));
  });
});
