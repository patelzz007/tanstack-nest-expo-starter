import { LIST_SLOT_INDEX } from "@repo/ui-kit-logic";
import {
  Stepper,
  StepperContent,
  StepperDescription,
  StepperIndicator,
  StepperItem,
  StepperNav,
  StepperPanel,
  StepperSeparator,
  StepperTitle,
  StepperTrigger,
  type StepIndicators,
  useStepItem,
  useStepper,
} from "@repo/ui/components/stepper";
import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import * as React from "react";

const STEP_TITLES: readonly string[] = ["First", "Second", "Third"];

interface FixtureProps {
  readonly value: number;
  readonly onValueChange?: (value: number) => void;
  readonly indicators?: StepIndicators;
  readonly disabledStep?: number;
  readonly loadingStep?: number;
}

function Fixture({ value, onValueChange, indicators, disabledStep, loadingStep }: FixtureProps): React.JSX.Element {
  return (
    <Stepper value={value} onValueChange={onValueChange} orientation="vertical" indicators={indicators}>
      <StepperNav aria-label="Progress">
        {STEP_TITLES.map((title, index) => (
          <StepperItem key={title} step={index + 1} disabled={disabledStep === index + 1} loading={loadingStep === index + 1}>
            <StepperTrigger>
              <StepperIndicator>{index + 1}</StepperIndicator>
              <StepperTitle>{title}</StepperTitle>
              <StepperDescription>{`${title} description`}</StepperDescription>
            </StepperTrigger>
            {index < STEP_TITLES.length - 1 ? <StepperSeparator /> : null}
          </StepperItem>
        ))}
      </StepperNav>
      <StepperPanel>
        {STEP_TITLES.map((title, index) => (
          <StepperContent key={title} value={index + 1}>{`${title} content`}</StepperContent>
        ))}
      </StepperPanel>
    </Stepper>
  );
}

function shownContent(): HTMLElement {
  const [shown] = Array.from(document.querySelectorAll<HTMLElement>('[data-slot="stepper-content"]'));
  if (shown === undefined) throw new Error("no step content");
  return shown;
}

function items(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>('[data-slot="stepper-item"]'));
}

describe("Stepper", () => {
  it("renders a labelled navigation with one button per step", (): void => {
    render(<Fixture value={2} />);
    expect(screen.getByRole("navigation", { name: "Progress" }).dataset.orientation).toBe("vertical");
    expect(screen.getAllByRole("button")).toHaveLength(STEP_TITLES.length);
  });

  it("derives each step's state from the controlled value", (): void => {
    render(<Fixture value={2} />);
    expect(items().map((item) => item.dataset.state)).toEqual(["completed", "active", "inactive"]);
  });

  it("marks only the current step and keeps it as the single tab stop", (): void => {
    render(<Fixture value={2} />);
    const tabs = screen.getAllByRole("button");
    expect(tabs.map((node) => node.getAttribute("aria-current"))).toEqual([null, "step", null]);
    expect(tabs.map((node) => node.tabIndex)).toEqual([-1, 0, -1]);
  });

  it("shows only the active step's content, with no tab roles", (): void => {
    render(<Fixture value={2} />);
    expect(screen.getByText("Second content")).toBeTruthy();
    expect(screen.queryByText("First content")).toBeNull();
    expect(document.querySelector('[role="tablist"], [role="tab"], [role="tabpanel"]')).toBeNull();
  });

  it("asks the parent for a step instead of changing it itself", (): void => {
    const handleValueChange = vi.fn<(value: number) => void>();
    render(<Fixture value={2} onValueChange={handleValueChange} />);
    fireEvent.click(screen.getByRole("button", { name: /First/ }));
    expect(handleValueChange).toHaveBeenCalledExactlyOnceWith(1);
    expect(items()[LIST_SLOT_INDEX.second]?.dataset.state).toBe("active");
  });

  it("disables a step's trigger", (): void => {
    const handleValueChange = vi.fn<(value: number) => void>();
    render(<Fixture value={1} onValueChange={handleValueChange} disabledStep={3} />);
    const third = screen.getByRole("button", { name: /Third/ });
    expect(third.hasAttribute("disabled")).toBe(true);
    fireEvent.click(third);
    expect(handleValueChange).not.toHaveBeenCalled();
  });

  it("replaces indicator content per state with the root's indicators", (): void => {
    render(<Fixture value={2} loadingStep={2} indicators={{ completed: "done", loading: "busy" }} />);
    const indicators = Array.from(document.querySelectorAll('[data-slot="stepper-indicator"]')).map(
      (indicator) => indicator.textContent,
    );
    expect(indicators).toEqual(["done", "busy", "3"]);
  });

  it("moves focus between enabled triggers with the arrow keys, wrapping at the ends", (): void => {
    render(<Fixture value={1} />);
    const [first, second, third] = screen.getAllByRole("button");
    first?.focus();
    if (first !== undefined) fireEvent.keyDown(first, { key: "ArrowDown" });
    expect(document.activeElement).toBe(second);
    if (second !== undefined) fireEvent.keyDown(second, { key: "End" });
    expect(document.activeElement).toBe(third);
    if (third !== undefined) fireEvent.keyDown(third, { key: "ArrowDown" });
    expect(document.activeElement).toBe(first);
  });

  it("gives two steppers on one page distinct content ids", (): void => {
    render(
      <>
        <Fixture value={1} />
        <Fixture value={1} />
      </>,
    );
    const ids = Array.from(document.querySelectorAll('[data-slot="stepper-content"]'), (node) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("forwards refs to the trigger button", (): void => {
    const ref = React.createRef<HTMLButtonElement>();
    render(
      <Stepper value={1}>
        <StepperNav>
          <StepperItem step={1}>
            <StepperTrigger ref={ref}>Go</StepperTrigger>
          </StepperItem>
        </StepperNav>
      </Stepper>,
    );
    expect(ref.current?.tagName).toBe("BUTTON");
  });

  it("sizes the indicator through its size variant", (): void => {
    render(
      <Stepper value={1}>
        <StepperNav>
          <StepperItem step={1}>
            <StepperIndicator size="md">1</StepperIndicator>
          </StepperItem>
        </StepperNav>
      </Stepper>,
    );
    expect(document.querySelector('[data-slot="stepper-indicator"]')?.className).toContain("size-8");
  });
  it("points the current step at its mounted content with aria-controls", (): void => {
    render(<Fixture value={2} />);
    const tabs = screen.getAllByRole("button");
    expect(tabs.map((node) => node.hasAttribute("aria-controls"))).toEqual([false, true, false]);
    expect(screen.getByRole("button", { name: /Second/ }).getAttribute("aria-controls")).toBe(shownContent().id);
  });

  it("follows the panel when the active step changes", (): void => {
    const { rerender } = render(<Fixture value={1} />);
    rerender(<Fixture value={3} />);
    expect(screen.getByRole("button", { name: /First/ }).hasAttribute("aria-controls")).toBe(false);
    expect(screen.getByRole("button", { name: /Third/ }).getAttribute("aria-controls")).toBe(shownContent().id);
  });

  it("points every button at its force-mounted, hidden content", (): void => {
    render(
      <Stepper value={1}>
        <StepperNav>
          {STEP_TITLES.map((title, index) => (
            <StepperItem key={title} step={index + 1}>
              <StepperTrigger>{title}</StepperTrigger>
            </StepperItem>
          ))}
        </StepperNav>
        {STEP_TITLES.map((title, index) => (
          <StepperContent key={title} value={index + 1} forceMount>{`${title} content`}</StepperContent>
        ))}
      </Stepper>,
    );
    const panels = Array.from(document.querySelectorAll<HTMLElement>('[data-slot="stepper-content"]'));
    expect(screen.getAllByRole("button").map((node) => node.getAttribute("aria-controls"))).toEqual(
      panels.map((panel) => panel.id),
    );
    expect(panels.map((panel) => panel.hidden)).toEqual([false, true, true]);
  });

  it("leaves aria-controls off a stepper with no panels", (): void => {
    render(
      <Stepper value={1}>
        <StepperNav>
          <StepperItem step={1}>
            <StepperTrigger>Only</StepperTrigger>
          </StepperItem>
        </StepperNav>
      </Stepper>,
    );
    expect(screen.getByRole("button").hasAttribute("aria-controls")).toBe(false);
  });

  it("starts at defaultValue and moves on a press when no value controls it", (): void => {
    const handleValueChange = vi.fn<(value: number) => void>();
    render(
      <Stepper defaultValue={2} onValueChange={handleValueChange}>
        <StepperNav>
          {STEP_TITLES.map((title, index) => (
            <StepperItem key={title} step={index + 1}>
              <StepperTrigger>{title}</StepperTrigger>
            </StepperItem>
          ))}
        </StepperNav>
      </Stepper>,
    );
    expect(screen.getByRole("button", { name: "Second" }).getAttribute("aria-current")).toBe("step");

    fireEvent.click(screen.getByRole("button", { name: "Third" }));

    expect(screen.getByRole("button", { name: "Third" }).getAttribute("aria-current")).toBe("step");
    expect(handleValueChange).toHaveBeenCalledExactlyOnceWith(3);
  });

  it("starts at the first step and forwards every part's ref", (): void => {
    const root = React.createRef<HTMLDivElement>();
    const nav = React.createRef<HTMLDivElement>();
    const item = React.createRef<HTMLDivElement>();
    const indicator = React.createRef<HTMLDivElement>();
    const title = React.createRef<HTMLHeadingElement>();
    const description = React.createRef<HTMLDivElement>();
    const separator = React.createRef<HTMLDivElement>();
    const panel = React.createRef<HTMLDivElement>();
    const content = React.createRef<HTMLDivElement>();
    render(
      <Stepper ref={root}>
        <StepperNav ref={nav}>
          <StepperItem ref={item} step={1}>
            <StepperIndicator ref={indicator}>1</StepperIndicator>
            <StepperTitle ref={title}>Title</StepperTitle>
            <StepperDescription ref={description}>Description</StepperDescription>
            <StepperSeparator ref={separator} />
          </StepperItem>
        </StepperNav>
        <StepperPanel ref={panel}>
          <StepperContent ref={content} value={1}>
            Content
          </StepperContent>
        </StepperPanel>
      </Stepper>,
    );

    const parts = [root, nav, item, indicator, title, description, separator, panel, content];
    expect(parts.map((part) => part.current?.dataset["slot"])).toEqual([
      "stepper",
      "stepper-nav",
      "stepper-item",
      "stepper-indicator",
      "stepper-title",
      "stepper-description",
      "stepper-separator",
      "stepper-panel",
      "stepper-content",
    ]);
  });
});

const TITLES: readonly string[] = ["First", "Second", "Third"];

function Steps(): React.JSX.Element {
  return (
    <Stepper value={1}>
      <StepperNav aria-label="Progress">
        {TITLES.map((title: string, index: number): React.JSX.Element => (
          <StepperItem key={title} step={index + 1}>
            <StepperTrigger>{title}</StepperTrigger>
          </StepperItem>
        ))}
      </StepperNav>
    </Stepper>
  );
}

function stepButton(name: string): HTMLElement {
  return screen.getByRole("button", { name });
}

function press(target: HTMLElement, key: string): boolean {
  return fireEvent.keyDown(target, { key });
}

describe("stepper keyboard", () => {
  it("walks the triggers with the arrows, wraps at both ends, jumps with Home and End, and ignores other keys", (): void => {
    render(<Steps />);
    press(stepButton("First"), "ArrowRight");
    expect(document.activeElement).toBe(stepButton("Second"));
    press(stepButton("Second"), "ArrowDown");
    expect(document.activeElement).toBe(stepButton("Third"));
    press(stepButton("Third"), "ArrowRight");
    expect(document.activeElement).toBe(stepButton("First"));
    press(stepButton("First"), "ArrowUp");
    expect(document.activeElement).toBe(stepButton("Third"));
    press(stepButton("Third"), "ArrowLeft");
    expect(document.activeElement).toBe(stepButton("Second"));
    press(stepButton("Second"), "Home");
    expect(document.activeElement).toBe(stepButton("First"));
    press(stepButton("First"), "End");
    expect(document.activeElement).toBe(stepButton("Third"));
    // Not handled: the event is not cancelled.
    expect(press(stepButton("Third"), "Enter")).toBe(true);
  });

  it("leaves a trigger outside a nav alone", (): void => {
    render(
      <Stepper value={1}>
        <StepperItem step={1}>
          <StepperTrigger>Lonely</StepperTrigger>
        </StepperItem>
      </Stepper>,
    );
    expect(press(stepButton("Lonely"), "ArrowRight")).toBe(true);
  });

  it("counts two contents for one step apart, so dropping one keeps the button's content link", (): void => {
    function Twice({ both }: { readonly both: boolean }): React.JSX.Element {
      return (
        <Stepper value={1}>
          <StepperNav aria-label="Progress">
            <StepperItem step={1}>
              <StepperTrigger>Only</StepperTrigger>
            </StepperItem>
          </StepperNav>
          <StepperPanel>
            <StepperContent value={1}>One</StepperContent>
            {both ? <StepperContent value={1}>Again</StepperContent> : null}
          </StepperPanel>
        </Stepper>
      );
    }
    const { rerender } = render(<Twice both />);
    expect(stepButton("Only").getAttribute("aria-controls")).not.toBeNull();
    rerender(<Twice both={false} />);
    expect(stepButton("Only").getAttribute("aria-controls")).not.toBeNull();
  });

  it("refuses to read the stepper or the step outside them", (): void => {
    expect((): void => {
      renderHook(useStepper);
    }).toThrow("useStepper must be used within a Stepper");
    expect((): void => {
      renderHook(useStepItem);
    }).toThrow("useStepItem must be used within a StepperItem");
  });
});
