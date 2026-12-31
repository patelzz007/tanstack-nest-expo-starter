import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
// Two faults that could be seen in every composed dialog. Rows without content left empty space below the buttons, and
// a scrolling box around the buttons cut off their focus ring. jsdom has no layout, so these read the classes.
import { render, screen } from "@testing-library/react";
import type { JSX } from "react";

function Composed({ className, undoHint }: { readonly className?: string; readonly undoHint?: string }): JSX.Element {
  return (
    <AlertDialog open>
      <AlertDialogContent className={className} undoHint={undoHint}>
        <AlertDialogTitle>Delete the board?</AlertDialogTitle>
        <AlertDialogFooter>
          <AlertDialogAction>Delete</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** The elements around the action, from the closest one up to the dialog itself, which is left out. */
function boxesAroundAction(): readonly Element[] {
  const dialog = screen.getByRole("alertdialog");
  const boxes: Element[] = [];
  let box = screen.getByRole("button", { name: "Delete" }).parentElement;
  while (box !== null && box !== dialog) {
    boxes.push(box);
    box = box.parentElement;
  }
  return boxes;
}

describe("AlertDialogContent's spacing", () => {
  it("takes no room for guards it does not have, and reserves no row for them", () => {
    render(<Composed />);

    const guards = document.querySelector("[data-slot=alert-dialog-guards]");
    expect(guards).toBeEmptyDOMElement();
    expect(guards).toHaveClass("empty:hidden");
    expect(boxesAroundAction().filter((box) => box.className.includes("grid-rows-"))).toEqual([]);
  });

  it("shows the guards it does have", () => {
    render(<Composed undoHint="You can restore it for 30 days." />);

    expect(document.querySelector("[data-slot=alert-dialog-guards]")).toHaveTextContent("You can restore it for 30 days.");
  });
});

describe("AlertDialogContent's scrolling", () => {
  it("scrolls as a whole, so that nothing inside its padding cuts off a focus ring", () => {
    render(<Composed />);

    expect(screen.getByRole("alertdialog")).toHaveClass("overflow-y-auto!");
    expect(boxesAroundAction().length).toBeGreaterThan(0);
    expect(boxesAroundAction().filter((box) => box.className.includes("overflow-"))).toEqual([]);
  });

  it("still scrolls to its buttons when the caller clips its corners", () => {
    render(<Composed className="overflow-hidden" />);

    expect(screen.getByRole("alertdialog")).toHaveClass("overflow-hidden", "overflow-y-auto!");
  });
});
