import { Menubar, MenubarContent, MenubarItem, MenubarMenu, MenubarTrigger } from "@repo/ui/components/menubar";
import * as React from "react";

export function MenubarDo1Example(): React.JSX.Element {
  return (
    <Menubar>
      <MenubarMenu>
        <MenubarTrigger>File</MenubarTrigger>
        <MenubarContent>
          <MenubarItem>File settings</MenubarItem>
        </MenubarContent>
      </MenubarMenu>
      <MenubarMenu>
        <MenubarTrigger>Edit</MenubarTrigger>
        <MenubarContent>
          <MenubarItem>Edit settings</MenubarItem>
        </MenubarContent>
      </MenubarMenu>
      <MenubarMenu>
        <MenubarTrigger>View</MenubarTrigger>
        <MenubarContent>
          <MenubarItem>View settings</MenubarItem>
        </MenubarContent>
      </MenubarMenu>
    </Menubar>
  );
}
