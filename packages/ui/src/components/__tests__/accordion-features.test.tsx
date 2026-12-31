import {
  Accordion,
  AccordionContent,
  AccordionItem,
  type AccordionItemStatus,
  type AccordionProps,
  type AccordionRef,
  type AccordionSize,
  AccordionTrigger,
  type AccordionTriggerProps,
  type AccordionVariant,
  measureAccordionContent,
  toAccordionValues,
} from "@repo/ui/components/accordion";
import { useAccordionContext } from "@repo/ui/components/accordion-context";
import { act, cleanup, createEvent, fireEvent, render, renderHook, screen } from "@testing-library/react";
import * as React from "react";
import { renderToString } from "react-dom/server";

const PERSIST_KEY = "accordion-test";

afterEach((): void => {
  cleanup();
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  vi.restoreAllMocks();
});

const SECTIONS = [
  { value: "billing", title: "Billing" },
  { value: "security", title: "Security" },
  { value: "team", title: "Team" },
];

/** Three sections, each a trigger and a panel saying "<title> body". */
function Sections(props: AccordionProps & { handle?: React.Ref<AccordionRef> }): React.JSX.Element {
  const { handle, ...rest } = props;
  return (
    <Accordion ref={handle} {...rest}>
      {SECTIONS.map((section) => (
        <AccordionItem key={section.value} value={section.value} id={`section-${section.value}`}>
          <AccordionTrigger>{section.title}</AccordionTrigger>
          <AccordionContent keepMounted>{`${section.title} body`}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}

function renderSections(props: AccordionProps = {}): { current: AccordionRef | null } {
  const handle = React.createRef<AccordionRef>();
  render(<Sections handle={handle} {...props} />);
  return handle;
}

function trigger(name: string): HTMLElement {
  return screen.getByRole("button", { name });
}

function openSections(): string[] {
  return SECTIONS.filter((section) => trigger(section.title).getAttribute("aria-expanded") === "true").map(
    (section) => section.value,
  );
}

function item(name: string): HTMLElement {
  const found = trigger(name).closest<HTMLElement>("[data-slot='accordion-item']");
  if (found === null) {
    throw new Error(`No item for ${name}`);
  }
  return found;
}

function emit(name: string): void {
  act((): void => {
    window.dispatchEvent(new Event(name));
  });
}

describe("Accordion: the default look", () => {
  it("is this design system's, class for class", (): void => {
    renderSections({ defaultValue: ["billing"] });

    expect(document.querySelector("[data-slot='accordion']")).toHaveAttribute("class", "flex w-full flex-col");
    expect(item("Billing")).toHaveAttribute("class", "not-last:border-b");
    expect(trigger("Billing").parentElement).toHaveAttribute("class", "flex");
    expect(trigger("Billing").getAttribute("class")).toBe(
      "group/accordion-trigger relative flex flex-1 items-start justify-between rounded-lg border border-transparent py-2.5 text-left text-sm font-medium transition-all outline-none hover:underline focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:after:border-ring aria-disabled:pointer-events-none aria-disabled:opacity-50 **:data-[slot=accordion-trigger-icon]:ml-auto **:data-[slot=accordion-trigger-icon]:size-4 **:data-[slot=accordion-trigger-icon]:text-muted-foreground",
    );
    const body = screen.getByText("Billing body");
    expect(body.getAttribute("class")).toBe(
      "h-(--accordion-panel-height) pt-0 pb-2.5 data-ending-style:h-0 data-starting-style:h-0 [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground [&_p:not(:last-child)]:mb-4",
    );
    expect(body.parentElement).toHaveAttribute(
      "class",
      "overflow-hidden text-sm data-open:animate-accordion-down data-closed:animate-accordion-up",
    );
  });

  it("keeps the label and the two chevrons directly in the trigger", (): void => {
    renderSections();

    const children = [...trigger("Billing").childNodes].map((node) => node.nodeName);
    expect(children).toEqual(["#text", "svg", "svg"]);
    expect(trigger("Billing").querySelector(".lucide-chevron-down")).not.toBeNull();
    expect(trigger("Billing").querySelector(".lucide-chevron-up")).not.toBeNull();
  });
});

describe("Accordion: the imperative API", () => {
  it("expands and collapses everything when multiple", (): void => {
    const handle = renderSections({ multiple: true });

    act((): void => handle.current?.expandAll());
    expect(openSections()).toEqual(["billing", "security", "team"]);
    expect(handle.current?.getValue()).toEqual(["billing", "security", "team"]);

    act((): void => handle.current?.collapseAll());
    expect(openSections()).toEqual([]);
  });

  it("opens only the first section on expandAll when one at a time", (): void => {
    const handle = renderSections();

    act((): void => handle.current?.expandAll());

    expect(openSections()).toEqual(["billing"]);
  });

  it("does nothing on expandAll when no section has a value", (): void => {
    const handle = React.createRef<AccordionRef>();
    render(
      <Accordion ref={handle}>
        <AccordionItem>
          <AccordionTrigger>Nameless</AccordionTrigger>
          <AccordionContent>Body</AccordionContent>
        </AccordionItem>
      </Accordion>,
    );

    act((): void => handle.current?.expandAll());

    expect(handle.current?.getValue()).toEqual([]);
  });

  it("builds on earlier calls made in the same tick", (): void => {
    const handle = renderSections({ multiple: true });

    act((): void => {
      handle.current?.expand("billing");
      handle.current?.expand("team");
      handle.current?.expand("team");
    });
    expect(openSections()).toEqual(["billing", "team"]);

    act((): void => handle.current?.collapse("billing"));
    expect(openSections()).toEqual(["team"]);

    act((): void => handle.current?.toggle("security"));
    expect(openSections()).toEqual(["security", "team"]);
    act((): void => handle.current?.toggle("security"));
    expect(openSections()).toEqual(["team"]);
  });

  it("replaces the open section when one at a time", (): void => {
    const handle = renderSections();

    act((): void => handle.current?.expand("billing"));
    act((): void => handle.current?.toggle("team"));

    expect(openSections()).toEqual(["team"]);
  });

  it("asks a controlled caller instead of opening itself", (): void => {
    const onValueChange = vi.fn();
    const handle = renderSections({ value: ["billing"], onValueChange });

    act((): void => handle.current?.collapseAll());

    expect(onValueChange).toHaveBeenCalledWith([], expect.objectContaining({ reason: "none", isCanceled: false }));
    expect(openSections()).toEqual(["billing"]);
    expect(handle.current?.getValue()).toEqual(["billing"]);
  });

  it("hands a controlled caller inert cancel and propagate actions", (): void => {
    const onValueChange: NonNullable<AccordionProps["onValueChange"]> = vi.fn((_next, details) => {
      details.cancel();
      details.allowPropagation();
    });
    const handle = renderSections({ value: [], onValueChange });

    act((): void => handle.current?.expand("team"));

    expect(onValueChange).toHaveBeenCalledOnce();
  });
});

describe("Accordion: a handle kept after unmount", () => {
  it("finds no items", (): void => {
    const onValueChange = vi.fn();
    const handle = React.createRef<AccordionRef>();
    const view = render(<Sections handle={handle} multiple value={[]} onValueChange={onValueChange} />);
    const api = handle.current;
    view.unmount();

    api?.expandAll();

    expect(onValueChange).toHaveBeenCalledWith([], expect.anything());
  });
});

describe("Accordion: controlled and uncontrolled", () => {
  it("follows the value it is given", (): void => {
    const onValueChange = vi.fn();
    const view = render(<Sections value={[]} onValueChange={onValueChange} />);

    fireEvent.click(trigger("Security"));
    expect(onValueChange).toHaveBeenCalledWith(["security"], expect.anything());
    expect(openSections()).toEqual([]);

    view.rerender(<Sections value={["security"]} onValueChange={onValueChange} />);
    expect(openSections()).toEqual(["security"]);
  });

  it("ignores a defaultValue that changes after mounting", (): void => {
    const view = render(<Sections defaultValue={["billing"]} />);

    view.rerender(<Sections defaultValue={["team"]} />);

    expect(openSections()).toEqual(["billing"]);
  });

  it("stays as it was when an uncontrolled caller cancels the change", (): void => {
    renderSections({ onValueChange: (_next, details) => details.cancel() });

    fireEvent.click(trigger("Team"));

    expect(openSections()).toEqual([]);
  });

  it("names the group when there is no visible heading, and renders through `render`", (): void => {
    renderSections({ ariaLabel: "Account settings", render: <section /> });

    expect(screen.getByRole("group", { name: "Account settings" }).tagName).toBe("SECTION");
  });

  it("leaves a disabled section closed, and marks it", (): void => {
    renderSections({ disabled: true, variant: "bordered" });

    fireEvent.click(trigger("Billing"));

    expect(openSections()).toEqual([]);
    expect(item("Billing")).toHaveAttribute("data-disabled");
    expect(item("Billing")).toHaveClass("data-disabled:opacity-50");
  });
});

describe("Accordion: remembering open sections (persistKey)", () => {
  it("restores the sections open last time, and saves each change", (): void => {
    window.sessionStorage.setItem(PERSIST_KEY, JSON.stringify(["security"]));
    renderSections({ persistKey: PERSIST_KEY });
    expect(openSections()).toEqual(["security"]);

    fireEvent.click(trigger("Team"));
    expect(window.sessionStorage.getItem(PERSIST_KEY)).toBe(JSON.stringify(["team"]));

    fireEvent.click(trigger("Team"));
    expect(window.sessionStorage.getItem(PERSIST_KEY)).toBe("[]");
  });

  it("restores under strict mode, which runs effects twice", (): void => {
    window.sessionStorage.setItem(PERSIST_KEY, JSON.stringify(["security"]));

    render(<Sections persistKey={PERSIST_KEY} />, { wrapper: React.StrictMode });

    expect(openSections()).toEqual(["security"]);
  });

  it("renders closed on the server, so the client markup matches", (): void => {
    window.sessionStorage.setItem(PERSIST_KEY, JSON.stringify(["security"]));

    const markup = renderToString(<Sections persistKey={PERSIST_KEY} />);

    expect(markup).not.toContain('aria-expanded="true"');
  });

  it.each([
    ["broken JSON", "{not json"],
    ["something that is not a list of values", JSON.stringify({ open: "billing" })],
  ])("starts closed with %s", (_case: string, saved: string): void => {
    window.sessionStorage.setItem(PERSIST_KEY, saved);

    renderSections({ persistKey: PERSIST_KEY });

    expect(openSections()).toEqual([]);
  });

  it("prefers defaultValue over what was saved", (): void => {
    window.sessionStorage.setItem(PERSIST_KEY, JSON.stringify(["security"]));

    renderSections({ persistKey: PERSIST_KEY, defaultValue: ["billing"] });

    expect(openSections()).toEqual(["billing"]);
  });

  it("keeps working when storage is blocked", (): void => {
    const blocked = (): null => {
      throw new Error("SecurityError");
    };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
    renderSections({ persistKey: PERSIST_KEY });

    fireEvent.click(trigger("Billing"));

    expect(openSections()).toEqual(["billing"]);
  });

  it("saves nothing for a controlled accordion", (): void => {
    const view = render(<Sections persistKey={PERSIST_KEY} value={["billing"]} />);

    view.rerender(<Sections persistKey={PERSIST_KEY} value={["team"]} />);

    expect(window.sessionStorage.getItem(PERSIST_KEY)).toBeNull();
  });
});

describe("Accordion: deep links (hashSync)", () => {
  it("opens the section the hash names, and keeps the hash on the last opened one without losing history state", (): void => {
    window.history.replaceState({ key: "router" }, "", "/#section-team");
    renderSections({ hashSync: true, multiple: true });
    expect(openSections()).toEqual(["team"]);

    fireEvent.click(trigger("Billing"));

    expect(window.location.hash).toBe("#section-billing");
    expect(window.history.state).toEqual({ key: "router" });
  });

  it("links by value when an item has no id", (): void => {
    window.history.replaceState(null, "", "/#beta");
    render(
      <Accordion hashSync multiple>
        {["alpha", "beta"].map((value) => (
          <AccordionItem key={value} value={value}>
            <AccordionTrigger>{value}</AccordionTrigger>
          </AccordionItem>
        ))}
      </Accordion>,
    );
    expect(trigger("beta")).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(trigger("alpha"));

    expect(window.location.hash).toBe("#alpha");
  });

  it("keeps the hash the page was opened with over defaultValue, under strict mode too", (): void => {
    window.history.replaceState(null, "", "/#section-team");

    render(<Sections hashSync defaultValue={["billing"]} />, { wrapper: React.StrictMode });

    expect(openSections()).toEqual(["team"]);
    expect(window.location.hash).toBe("#section-team");
  });

  it("leaves the hash when the last section closes, and opens nothing for an unknown one", (): void => {
    window.history.replaceState(null, "", "/#elsewhere");
    renderSections({ hashSync: true });
    expect(openSections()).toEqual([]);

    fireEvent.click(trigger("Billing"));
    fireEvent.click(trigger("Billing"));

    expect(window.location.hash).toBe("#section-billing");
  });

  it("leaves the URL alone without hashSync", (): void => {
    window.history.replaceState(null, "", "/#section-team");
    renderSections();

    fireEvent.click(trigger("Billing"));

    expect(openSections()).toEqual(["billing"]);
    expect(window.location.hash).toBe("#section-team");
  });
});

describe("Accordion: printing (expandOnPrint)", () => {
  it("has every section open by the time the print handler returns, then restores", (): void => {
    renderSections({ expandOnPrint: true, multiple: true, defaultValue: ["security"] });

    let openWhilePrinting: string[] = [];
    const read = (): void => {
      openWhilePrinting = openSections();
    };
    window.addEventListener("beforeprint", read);
    window.dispatchEvent(new Event("beforeprint"));
    window.removeEventListener("beforeprint", read);
    expect(openWhilePrinting).toEqual(["billing", "security", "team"]);

    emit("afterprint");
    expect(openSections()).toEqual(["security"]);
  });

  it("changes nothing on an afterprint without a beforeprint, or without expandOnPrint", (): void => {
    renderSections({ expandOnPrint: true, defaultValue: ["team"] });
    emit("afterprint");
    expect(openSections()).toEqual(["team"]);

    cleanup();
    renderSections({ multiple: true });
    emit("beforeprint");
    expect(openSections()).toEqual([]);
  });
});

describe("Accordion: drag to reorder", () => {
  const dragData = (): { dataTransfer: { effectAllowed: string; dropEffect: string } } => ({
    dataTransfer: { effectAllowed: "", dropEffect: "" },
  });

  it("reports the new order after a drop", (): void => {
    const onReorder = vi.fn();
    renderSections({ reorderable: true, onReorder });
    const start = dragData();
    const over = dragData();

    fireEvent.dragStart(item("Team"), start);
    fireEvent.dragOver(item("Billing"), over);
    fireEvent.drop(item("Billing"), dragData());

    expect(start.dataTransfer.effectAllowed).toBe("move");
    expect(over.dataTransfer.dropEffect).toBe("move");
    expect(onReorder).toHaveBeenCalledWith(["team", "billing", "security"]);
  });

  it("reports nothing for a drop on itself, after a drag ended, or with nothing dragged", (): void => {
    const onReorder = vi.fn();
    renderSections({ reorderable: true, onReorder });

    fireEvent.dragStart(item("Team"), dragData());
    fireEvent.drop(item("Team"), dragData());
    fireEvent.drop(item("Billing"), dragData());
    fireEvent.dragStart(item("Team"), dragData());
    fireEvent.dragEnd(item("Team"));
    fireEvent.drop(item("Billing"), dragData());

    expect(onReorder).not.toHaveBeenCalled();
  });

  it("ignores items without a value and drags from elsewhere", (): void => {
    const onReorder = vi.fn();
    render(
      <Accordion reorderable onReorder={onReorder}>
        <AccordionItem value="kept">
          <AccordionTrigger>Kept</AccordionTrigger>
        </AccordionItem>
        <AccordionItem>
          <AccordionTrigger>Nameless</AccordionTrigger>
        </AccordionItem>
        <AccordionItem value="gone" data-accordion-value="renamed">
          <AccordionTrigger>Gone</AccordionTrigger>
        </AccordionItem>
      </Accordion>,
    );

    fireEvent.dragStart(item("Kept"), dragData());
    fireEvent.drop(item("Nameless"), dragData());
    fireEvent.drop(item("Gone"), dragData());
    fireEvent.dragStart(item("Nameless"), dragData());
    fireEvent.drop(item("Kept"), dragData());
    fireEvent.dragStart(item("Gone"), dragData());
    fireEvent.drop(item("Kept"), dragData());

    expect(onReorder).not.toHaveBeenCalled();
  });

  it("leaves a nested accordion's items out of the order, and its drags to itself", (): void => {
    const onOuter = vi.fn();
    const onInner = vi.fn();
    render(
      <Accordion reorderable onReorder={onOuter} defaultValue={["first"]}>
        <AccordionItem value="first">
          <AccordionTrigger>First</AccordionTrigger>
          <AccordionContent>
            <Accordion reorderable onReorder={onInner}>
              <AccordionItem value="inner-a">
                <AccordionTrigger>Inner A</AccordionTrigger>
              </AccordionItem>
              <AccordionItem value="inner-b">
                <AccordionTrigger>Inner B</AccordionTrigger>
              </AccordionItem>
            </Accordion>
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="second">
          <AccordionTrigger>Second</AccordionTrigger>
        </AccordionItem>
      </Accordion>,
    );

    fireEvent.dragStart(item("Inner B"), dragData());
    fireEvent.dragOver(item("Inner A"), dragData());
    fireEvent.drop(item("Inner A"), dragData());
    fireEvent.dragEnd(item("Inner B"));
    expect(onInner).toHaveBeenCalledWith(["inner-b", "inner-a"]);
    expect(onOuter).not.toHaveBeenCalled();

    fireEvent.dragStart(item("Second"), dragData());
    fireEvent.drop(item("First"), dragData());
    expect(onOuter).toHaveBeenCalledWith(["second", "first"]);
  });

  it.each([true, false])("calls the caller's own drag handlers when reorderable is %s", (reorderable: boolean): void => {
    const handlers = { onDragStart: vi.fn(), onDragOver: vi.fn(), onDrop: vi.fn(), onDragEnd: vi.fn() };
    render(
      <Accordion reorderable={reorderable}>
        <AccordionItem value="one" {...handlers}>
          <AccordionTrigger>One</AccordionTrigger>
        </AccordionItem>
      </Accordion>,
    );

    fireEvent(item("One"), createEvent.dragStart(item("One"), dragData()));
    fireEvent.dragOver(item("One"), dragData());
    fireEvent.drop(item("One"), dragData());
    fireEvent.dragEnd(item("One"));

    for (const handler of Object.values(handlers)) {
      expect(handler).toHaveBeenCalledOnce();
    }
  });

  it("is draggable, with a grip, only when reorderable", (): void => {
    renderSections();
    expect(item("Billing")).not.toHaveAttribute("draggable");

    cleanup();
    renderSections({ reorderable: true });
    expect(item("Billing")).toHaveAttribute("draggable", "true");
    expect(trigger("Billing").querySelector(".lucide-grip-vertical")).not.toBeNull();
  });
});

describe("AccordionItem", () => {
  function Lazy(props: AccordionProps): React.JSX.Element {
    return (
      <Accordion {...props}>
        <AccordionItem value="lazy" lazy>
          <AccordionTrigger>Reports</AccordionTrigger>
          <AccordionContent keepMounted>Report body</AccordionContent>
        </AccordionItem>
      </Accordion>
    );
  }

  it("mounts a lazy panel's children once opened, and keeps them after closing", (): void => {
    render(<Lazy />);
    expect(screen.queryByText("Report body")).toBeNull();

    fireEvent.click(trigger("Reports"));
    fireEvent.click(trigger("Reports"));

    expect(screen.getByText("Report body")).toBeInTheDocument();
  });

  it("mounts a lazy panel that is opened without a click", (): void => {
    const view = render(<Lazy value={[]} />);

    view.rerender(<Lazy value={["lazy"]} />);

    expect(screen.getByText("Report body")).toBeInTheDocument();
  });

  it("mounts a lazy panel of an item without a value when clicked", (): void => {
    render(
      <Accordion>
        <AccordionItem lazy>
          <AccordionTrigger>Nameless</AccordionTrigger>
          <AccordionContent>Nameless body</AccordionContent>
        </AccordionItem>
      </Accordion>,
    );

    fireEvent.click(trigger("Nameless"));

    expect(screen.getByText("Nameless body")).toBeInTheDocument();
  });

  it.each([
    [true, "Name"],
    [false, "Profile"],
  ])("with autofocusContent=%s leaves focus on %s", (autofocusContent: boolean, focused: string): void => {
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => frames.push(callback));
    const onOpenChange = vi.fn();
    const ref = React.createRef<HTMLDivElement>();
    render(
      <Accordion>
        <AccordionItem ref={ref} value="form" autofocusContent={autofocusContent} onOpenChange={onOpenChange}>
          <AccordionTrigger>Profile</AccordionTrigger>
          <AccordionContent keepMounted>
            <button type="button" disabled>
              Disabled
            </button>
            <input aria-label="Name" />
          </AccordionContent>
        </AccordionItem>
      </Accordion>,
    );
    trigger("Profile").focus();

    fireEvent.click(trigger("Profile"));
    for (const frame of frames) {
      frame(0);
    }
    fireEvent.click(trigger("Profile"));

    expect(document.activeElement).toHaveAccessibleName(focused);
    expect(onOpenChange).toHaveBeenCalledWith(true, expect.anything());
    expect(ref.current).toHaveAttribute("data-slot", "accordion-item");
  });

  it("must be inside an Accordion", (): void => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => renderHook(() => useAccordionContext())).toThrow("Accordion parts must be rendered inside <Accordion>.");
  });
});

describe("AccordionTrigger", () => {
  function renderTrigger(props: AccordionTriggerProps): HTMLElement {
    render(
      <Accordion>
        <AccordionItem value="one">
          <AccordionTrigger data-testid="trigger" {...props} />
        </AccordionItem>
      </Accordion>,
    );
    return screen.getByTestId("trigger");
  }

  function marks(): (string | null)[] {
    return [...document.querySelectorAll("mark")].map((mark) => mark.textContent);
  }

  it("shows the icon it is given instead of the chevrons", (): void => {
    renderTrigger({ children: "Custom", icon: <span data-testid="custom-icon" /> });

    expect(screen.getByTestId("custom-icon")).toBeInTheDocument();
    expect(document.querySelector("[data-slot='accordion-trigger-icon']")).toBeNull();
  });

  const STATUSES: [AccordionItemStatus, string][] = [
    ["loading", "lucide-loader-circle"],
    ["done", "lucide-check"],
    ["error", "lucide-circle-alert"],
  ];

  it.each(STATUSES)("shows the %s status instead of the chevrons or icon", (status, iconClass): void => {
    renderTrigger({ children: "Sync", status, icon: <span data-testid="custom-icon" /> });

    expect(document.querySelector("[data-slot='accordion-status-icon']")).toHaveClass(iconClass);
    expect(screen.queryByTestId("custom-icon")).toBeNull();
    expect(document.querySelector("[data-slot='accordion-trigger-icon']")).toBeNull();
  });

  it("shows a shortcut and a count, including zero, before the chevrons", (): void => {
    const button = renderTrigger({ children: "Errors", shortcut: "⌘E", count: 0 });

    expect(button.textContent).toBe("Errors⌘E0");
    expect(button.querySelectorAll("[data-slot='accordion-trigger-slots'] [data-slot='accordion-trigger-icon']")).toHaveLength(2);
  });

  it("marks every match of the search, whatever its case, inside one label", (): void => {
    const button = renderTrigger({ children: "Billing and billing history", highlight: " BILL " });

    expect(marks()).toEqual(["Bill", "bill"]);
    expect(button.textContent).toBe("Billing and billing history");
    expect(button.querySelectorAll("[data-slot='accordion-trigger-label'] mark")).toHaveLength(2);
  });

  it("marks a match at the very end", (): void => {
    renderTrigger({ children: "Two-factor", highlight: "factor" });

    expect(marks()).toEqual(["factor"]);
  });

  it.each([
    { children: "Billing", highlight: "  " },
    { children: "Billing", highlight: "zzz" },
    { children: <strong>Billing</strong>, highlight: "Bill" },
  ])("leaves the label untouched for %o", (props): void => {
    renderTrigger(props);

    expect(marks()).toEqual([]);
    expect(document.querySelector("[data-slot='accordion-trigger-label']")).toBeNull();
  });

  it("pins the header with sticky", (): void => {
    const button = renderTrigger({ children: "Pinned", sticky: true });

    expect(button.parentElement).toHaveClass("sticky", "z-sticky");
  });
});

describe("Accordion: other looks", () => {
  const VARIANTS: [AccordionVariant, string, string][] = [
    ["bordered", "rounded-lg", "px-3"],
    ["ghost", "rounded-md", "px-2"],
    ["flush", "group/accordion-item", "px-2"],
  ];

  it.each(VARIANTS)("draws the %s variant", (variant, itemClass, padding): void => {
    renderSections({ variant, defaultValue: ["billing"] });

    expect(item("Billing")).toHaveClass(itemClass, "hover:bg-muted/40");
    expect(trigger("Billing")).toHaveClass(padding, "py-4");
    expect(screen.getByText("Billing body")).toHaveClass(padding, "pb-4");
  });

  const SIZES: [AccordionVariant, AccordionSize, string, string][] = [
    ["default", "sm", "py-2", "pb-2"],
    ["default", "lg", "py-3.5", "pb-4"],
    ["ghost", "sm", "py-2.5", "pb-3"],
    ["ghost", "lg", "py-5", "pb-5"],
  ];

  it.each(SIZES)("sizes the %s variant at %s", (variant, size, triggerClass, contentClass): void => {
    renderSections({ variant, size, defaultValue: ["billing"] });

    expect(trigger("Billing")).toHaveClass(triggerClass);
    expect(screen.getByText("Billing body")).toHaveClass(contentClass);
  });

  it("drops the dividers when not separated", (): void => {
    renderSections({ separated: false });

    expect(document.querySelector("[data-slot='accordion']")).toHaveClass("gap-0");
    expect(item("Billing")).not.toHaveClass("not-last:border-b");
  });

  it("does not animate when told not to", (): void => {
    renderSections({ animate: false, defaultValue: ["billing"] });

    expect(screen.getByText("Billing body").parentElement).toHaveAttribute("class", "overflow-hidden text-sm");
  });
});

describe("accordion helpers", () => {
  it("turns one value or a list into base-ui's list", (): void => {
    expect(toAccordionValues("billing")).toEqual(["billing"]);
    const values = ["billing", "team"];
    expect(toAccordionValues(values)).toEqual(values);
    expect(toAccordionValues(values)).not.toBe(values);
  });

  it("measures a panel's full height", (): void => {
    const element = document.createElement("div");
    Object.defineProperty(element, "scrollHeight", { value: 240 });

    expect(measureAccordionContent(element)).toBe(240);
  });
});
