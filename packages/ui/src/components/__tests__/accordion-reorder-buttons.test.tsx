import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@repo/ui/components/accordion";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

afterEach((): void => {
  cleanup();
});

function Sections({ onReorder }: { readonly onReorder: (values: readonly string[]) => void }): React.JSX.Element {
  const [order, setOrder] = React.useState<readonly string[]>(["Shipping", "Billing", "Returns"]);
  return (
    <Accordion
      reorderable
      onReorder={(next): void => {
        setOrder(next);
        onReorder(next);
      }}
    >
      {order.map((name) => (
        <AccordionItem key={name} value={name}>
          <AccordionTrigger>{name}</AccordionTrigger>
          <AccordionContent>{name} details</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}

const headings = (): (string | null)[] =>
  screen.getAllByRole("heading").map((heading) => heading.querySelector("button")?.textContent ?? null);
const button = (name: string, section: string): HTMLElement => screen.getByRole("button", { name, description: section });

describe("reordering an accordion without dragging", () => {
  it("moves a section from the keyboard, keeping the focus on the button and announcing the place", async () => {
    const user = userEvent.setup();
    const onReorder = vi.fn();
    render(<Sections onReorder={onReorder} />);

    button("Move section down", "Shipping").focus();
    await user.keyboard("{Enter}");

    expect(onReorder).toHaveBeenLastCalledWith(["Billing", "Shipping", "Returns"]);
    expect(headings()).toEqual(["Billing", "Shipping", "Returns"]);
    expect(document.activeElement).toBe(button("Move section down", "Shipping"));
    expect(screen.getByRole("status").textContent).toBe("Section is now 2 of 3.");

    await user.keyboard(" ");
    expect(headings()).toEqual(["Billing", "Returns", "Shipping"]);
  });

  it("moves up with a press, and stays put at either end", async () => {
    const user = userEvent.setup();
    const onReorder = vi.fn();
    render(<Sections onReorder={onReorder} />);

    await user.click(button("Move section up", "Shipping"));
    await user.click(button("Move section down", "Returns"));
    expect(onReorder).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toBe("Section is now 3 of 3.");

    await user.click(button("Move section up", "Returns"));
    expect(headings()).toEqual(["Shipping", "Returns", "Billing"]);
  });

  it("opens nothing when a move button is pressed, and takes other words", async () => {
    render(
      <Accordion reorderable labels={{ moveUp: "Up" }}>
        <AccordionItem value="one">
          <AccordionTrigger id="first-trigger">One</AccordionTrigger>
          <AccordionContent>Inside</AccordionContent>
        </AccordionItem>
      </Accordion>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Up", description: "One" }));

    expect(screen.queryByText("Inside")).toBeNull();
    expect(screen.getByRole("button", { name: "One" }).id).toBe("first-trigger");
  });

  it("has no buttons or announcer unless reorderable", () => {
    render(
      <Accordion>
        <AccordionItem value="one">
          <AccordionTrigger>One</AccordionTrigger>
        </AccordionItem>
      </Accordion>,
    );

    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.queryByRole("status")).toBeNull();
  });
});
