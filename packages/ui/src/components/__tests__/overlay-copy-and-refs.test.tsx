import { Dialog, DialogContent, DialogFooter, DialogTitle, DialogTrigger } from "@repo/ui/components/dialog";
import { Drawer, DrawerContent, DrawerTitle, DrawerTrigger } from "@repo/ui/components/drawer";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@repo/ui/components/hover-card";
import { Sheet, SheetContent, SheetTitle } from "@repo/ui/components/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/components/tooltip";
import { render, screen } from "@testing-library/react";
import * as React from "react";

describe("close button copy", () => {
  it("takes the dialog's from labels, and closeLabel wins over them", () => {
    render(
      <Dialog open>
        <DialogContent labels={{ close: "Fermer" }}>
          <DialogTitle>Titre</DialogTitle>
          <DialogFooter showCloseButton labels={{ close: "Annuler" }} />
          <DialogFooter showCloseButton closeLabel="Terminer" />
        </DialogContent>
      </Dialog>,
    );

    for (const name of ["Fermer", "Annuler", "Terminer"]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
  });

  it("names the corner button with closeLabel", () => {
    render(
      <Dialog open>
        <DialogContent closeLabel="Schließen">
          <DialogTitle>Titel</DialogTitle>
        </DialogContent>
      </Dialog>,
    );

    expect(screen.getByRole("button", { name: "Schließen" })).toBeInTheDocument();
  });

  it.each([
    [{ labels: { close: "Fermer" } }, "Fermer"],
    [{ closeLabel: "Schließen" }, "Schließen"],
  ])("names the sheet's button from %o", (props, name) => {
    render(
      <Sheet open>
        <SheetContent {...props}>
          <SheetTitle>Panel</SheetTitle>
        </SheetContent>
      </Sheet>,
    );

    expect(screen.getByRole("button", { name })).toBeInTheDocument();
  });
});

describe("overlay parts forward refs", () => {
  it("forwards a dialog trigger, popup and title", () => {
    const trigger = React.createRef<HTMLButtonElement>();
    const popup = React.createRef<HTMLDivElement>();
    const title = React.createRef<HTMLHeadingElement>();
    render(
      <Dialog open>
        <DialogTrigger ref={trigger}>Open</DialogTrigger>
        <DialogContent ref={popup}>
          <DialogTitle ref={title}>Title</DialogTitle>
        </DialogContent>
      </Dialog>,
    );

    expect(trigger.current).toBeInstanceOf(HTMLButtonElement);
    expect(popup.current).toBe(screen.getByRole("dialog"));
    expect(title.current).toBe(screen.getByText("Title"));
  });

  it("forwards a drawer trigger and popup", () => {
    const trigger = React.createRef<HTMLButtonElement>();
    const popup = React.createRef<HTMLDivElement>();
    render(
      <Drawer open>
        <DrawerTrigger ref={trigger}>Open</DrawerTrigger>
        <DrawerContent ref={popup}>
          <DrawerTitle>Title</DrawerTitle>
        </DrawerContent>
      </Drawer>,
    );

    expect(trigger.current).toBeInstanceOf(HTMLButtonElement);
    expect(popup.current).toBe(screen.getByRole("dialog"));
  });

  it("forwards a hover card trigger and popup", () => {
    const trigger = React.createRef<HTMLAnchorElement>();
    const popup = React.createRef<HTMLDivElement>();
    render(
      <HoverCard open>
        <HoverCardTrigger ref={trigger} href="/ada">
          Ada
        </HoverCardTrigger>
        <HoverCardContent ref={popup}>Preview</HoverCardContent>
      </HoverCard>,
    );

    expect(trigger.current).toBe(screen.getByRole("link", { name: "Ada" }));
    expect(popup.current).toBe(screen.getByText("Preview"));
  });

  it("forwards a tooltip trigger and bubble", () => {
    const trigger = React.createRef<HTMLButtonElement>();
    const bubble = React.createRef<HTMLDivElement>();
    render(
      <Tooltip open>
        <TooltipTrigger ref={trigger}>Save</TooltipTrigger>
        <TooltipContent ref={bubble}>Saves</TooltipContent>
      </Tooltip>,
    );

    expect(trigger.current).toBe(screen.getByRole("button", { name: "Save" }));
    expect(bubble.current).toBe(screen.getByText("Saves"));
  });
});
