import { Scrollspy } from "@repo/ui/components/scrollspy";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRef, useRef } from "react";

const SECTIONS = ["intro", "usage", "api"];

// jsdom has no layout: every box starts at the top of the page, unless a test places it.
beforeAll(() => Object.defineProperty(HTMLElement.prototype, "offsetTop", { configurable: true, value: 0 }));
afterAll(() => {
  Reflect.deleteProperty(HTMLElement.prototype, "offsetTop");
});

/** Lets a scroll settle, which is when the address is written. */
const settle = () => act(() => vi.advanceTimersByTime(200));

const Page = (props: { onUpdate?: (id: string) => void; history?: boolean; offset?: number }) => {
  const targetRef = useRef<HTMLDivElement>(null);
  return (
    <>
      <Scrollspy targetRef={targetRef} {...props}>
        {SECTIONS.map((id) => (
          <a key={id} href={`#${id}`} data-scrollspy-anchor={id}>
            {id} link
          </a>
        ))}
      </Scrollspy>
      <div ref={targetRef} data-testid="scroller">
        {SECTIONS.map((id) => (
          <section key={id} id={id}>
            {id}
          </section>
        ))}
      </div>
    </>
  );
};

const layout = () => {
  SECTIONS.forEach((id, index) => {
    const section = document.getElementById(id);
    if (section) Object.defineProperty(section, "offsetTop", { configurable: true, value: index * 300 });
  });
  const scroller = screen.getByTestId("scroller");
  Object.defineProperty(scroller, "scrollHeight", { configurable: true, value: 900 });
  Object.defineProperty(scroller, "clientHeight", { configurable: true, value: 200 });
  return scroller;
};

const activeLinks = () =>
  screen
    .getAllByRole("link")
    .filter((link) => link.getAttribute("data-active") === "true")
    .map((link) => link.textContent);

const scrollBy = (scroller: HTMLElement, top: number) => {
  scroller.scrollTop = top;
  fireEvent.scroll(scroller);
};

describe("Scrollspy", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.history.replaceState({}, "", "/");
  });
  afterEach(() => vi.useRealTimers());

  it("marks the section that has reached the top and syncs the hash", () => {
    const onUpdate = vi.fn();
    render(<Page onUpdate={onUpdate} />);
    const scroller = layout();

    scrollBy(scroller, 320);

    expect(activeLinks()).toEqual(["usage link"]);
    expect(onUpdate).toHaveBeenLastCalledWith("usage");
    expect(window.location.hash).toBe("");
    settle();
    expect(window.location.hash).toBe("#usage");
  });

  it("activates the last anchor at the bottom of the scroller", () => {
    render(<Page />);
    const scroller = layout();

    scrollBy(scroller, 700);

    expect(activeLinks()).toEqual(["api link"]);
  });

  it("applies the offset when deciding which section is current", () => {
    render(<Page offset={50} />);
    const scroller = layout();

    scrollBy(scroller, 260);

    expect(activeLinks()).toEqual(["usage link"]);
  });

  it("scrolls to the section when an anchor is clicked, without navigating", () => {
    render(<Page offset={20} />);
    const scroller = layout();
    const scrollTo = vi.spyOn(scroller, "scrollTo");

    const notCancelled = fireEvent.click(screen.getByRole("link", { name: "api link" }));

    expect(notCancelled).toBe(false);
    expect(scrollTo).toHaveBeenCalledWith({ top: 580, left: 0, behavior: "smooth" });
    expect(activeLinks()).toEqual(["api link"]);
  });

  it("leaves the URL alone when history is off", () => {
    render(<Page history={false} />);
    const scroller = layout();

    scrollBy(scroller, 320);
    settle();

    expect(activeLinks()).toEqual(["usage link"]);
    expect(window.location.hash).toBe("");
  });

  it("goes to the section named by the URL hash after mounting", () => {
    window.history.replaceState({}, "", "/#usage");
    const onUpdate = vi.fn();
    render(<Page onUpdate={onUpdate} />);
    layout();

    act(() => vi.advanceTimersByTime(100));

    expect(onUpdate).toHaveBeenCalledWith("usage");
  });
});

type TargetRef = NonNullable<React.ComponentProps<typeof Scrollspy>["targetRef"]>;

/** Renders anchors and sections with a caller-chosen scroll target, so no wrapper is implied. */
const Spy = ({
  targetRef,
  anchors = SECTIONS,
  ...props
}: Partial<React.ComponentProps<typeof Scrollspy>> & { anchors?: string[] }) => (
  <>
    <Scrollspy targetRef={targetRef} {...props}>
      {anchors.map((id) => (
        <a key={id} href={`#${id}`} data-scrollspy-anchor={id}>
          {id} link
        </a>
      ))}
    </Scrollspy>
    {SECTIONS.map((id) => (
      <section key={id} id={id}>
        {id}
      </section>
    ))}
  </>
);

const offsetSections = () => {
  SECTIONS.forEach((id, index) => {
    const section = document.getElementById(id);
    if (section) Object.defineProperty(section, "offsetTop", { configurable: true, value: index * 300 });
  });
};

const sized = (element: HTMLElement) => {
  Object.defineProperty(element, "scrollHeight", { configurable: true, value: 900 });
  Object.defineProperty(element, "clientHeight", { configurable: true, value: 200 });
  return element;
};

const link = (id: string) => screen.getByRole("link", { name: `${id} link` });

describe("Scrollspy targets and edge cases", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.history.replaceState({}, "", "/");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each<[string, TargetRef | undefined]>([
    ["no target", undefined],
    ["the document as the target", { current: document }],
  ])("spies on the page with %s", (_, targetRef) => {
    const page = sized(document.documentElement);
    const scrollTo = vi.spyOn(page, "scrollTo");
    render(<Spy targetRef={targetRef} smooth={false} />);
    offsetSections();

    fireEvent.click(link("usage"));
    expect(scrollTo).toHaveBeenCalledWith({ top: 300, left: 0, behavior: "auto" });

    page.scrollTop = 620;
    fireEvent.scroll(document);
    expect(activeLinks()).toEqual(["api link"]);

    page.scrollTop = 310;
    fireEvent.scroll(document);
    expect(activeLinks()).toEqual(["usage link"]);

    page.scrollTop = 0;
  });

  it("scrolls the element the browser names as the page's scroller", () => {
    const scroller = sized(document.createElement("div"));
    Object.defineProperty(document, "scrollingElement", { configurable: true, value: scroller });
    const scrollTo = vi.spyOn(scroller, "scrollTo");
    render(<Spy />);
    offsetSections();

    fireEvent.click(link("api"));

    expect(scrollTo).toHaveBeenCalledWith({ top: 600, left: 0, behavior: "smooth" });
    Reflect.deleteProperty(document, "scrollingElement");
  });

  it("measures sections from where they are on the page, not from their parent", () => {
    const target = sized(document.createElement("div"));
    Object.defineProperty(target, "offsetTop", { configurable: true, value: 100 });
    const wrapper = document.createElement("div");
    Object.defineProperty(wrapper, "offsetTop", { configurable: true, value: 50 });
    const scrollTo = vi.spyOn(target, "scrollTo");
    render(<Spy targetRef={{ current: target }} />);
    offsetSections();
    const usage = document.getElementById("usage");
    if (usage) Object.defineProperty(usage, "offsetParent", { configurable: true, value: wrapper });

    fireEvent.click(link("usage"));

    expect(scrollTo).toHaveBeenCalledWith({ top: 250, left: 0, behavior: "smooth" });
  });

  it("measures and scrolls the scroll-area viewport inside the target", () => {
    const container = document.createElement("div");
    const viewport = sized(document.createElement("div"));
    viewport.setAttribute("data-slot", "scroll-area-viewport");
    container.append(viewport);
    document.body.append(container);
    const scrollTo = vi.spyOn(viewport, "scrollTo");
    render(<Spy targetRef={{ current: container }} />);
    offsetSections();

    fireEvent.click(link("api"));
    expect(scrollTo).toHaveBeenCalledWith({ top: 600, left: 0, behavior: "smooth" });

    viewport.scrollTop = 300;
    fireEvent.scroll(viewport);
    expect(activeLinks()).toEqual(["usage link"]);

    container.remove();
  });

  it.each<[string, TargetRef]>([
    ["a target that has not mounted", { current: null }],
    ["another document", { current: document.implementation.createHTMLDocument("other") }],
  ])("has nothing to scroll or spy on for %s", (_, targetRef) => {
    const scrollTo = vi.spyOn(document.documentElement, "scrollTo");
    const onUpdate = vi.fn();
    render(<Spy targetRef={targetRef} onUpdate={onUpdate} />);
    offsetSections();
    act(() => vi.advanceTimersByTime(100));

    const notCancelled = fireEvent.click(link("usage"));
    fireEvent.scroll(document);
    fireEvent.scroll(document.body);

    expect(notCancelled).toBe(false);
    expect(onUpdate).not.toHaveBeenCalled();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("ignores scrolling that happens outside the target", () => {
    const target = sized(document.createElement("div"));
    const onUpdate = vi.fn();
    render(<Spy targetRef={{ current: target }} onUpdate={onUpdate} />);

    fireEvent.scroll(document);
    fireEvent.scroll(document.body);
    fireEvent.scroll(window);

    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("lets an anchor override the offset for both scrolling and highlighting", () => {
    const target = sized(document.createElement("div"));
    document.body.append(target);
    const scrollTo = vi.spyOn(target, "scrollTo");
    render(<Spy targetRef={{ current: target }} />);
    offsetSections();
    link("usage").setAttribute("data-scrollspy-offset", "100");

    fireEvent.click(link("usage"));
    expect(scrollTo).toHaveBeenCalledWith({ top: 200, left: 0, behavior: "smooth" });

    target.scrollTop = 210;
    fireEvent.scroll(target);
    expect(activeLinks()).toEqual(["usage link"]);

    target.remove();
  });

  it("skips anchors that name no section and clicks on anchors that lost their id", () => {
    const target = sized(document.createElement("div"));
    document.body.append(target);
    const scrollTo = vi.spyOn(target, "scrollTo");
    const onUpdate = vi.fn();
    render(<Spy targetRef={{ current: target }} anchors={["", "missing", "intro"]} onUpdate={onUpdate} />);
    offsetSections();

    fireEvent.scroll(target);
    expect(onUpdate).toHaveBeenLastCalledWith("intro");
    onUpdate.mockClear();

    fireEvent.click(link("missing"));
    link("intro").removeAttribute("data-scrollspy-anchor");
    fireEvent.click(screen.getByRole("link", { name: "intro link" }));

    expect(scrollTo).not.toHaveBeenCalled();
    expect(onUpdate).not.toHaveBeenCalled();
    target.remove();
  });

  it("does nothing when there are no anchors", () => {
    const target = sized(document.createElement("div"));
    document.body.append(target);
    const onUpdate = vi.fn();
    render(<Spy targetRef={{ current: target }} anchors={[]} onUpdate={onUpdate} />);

    fireEvent.scroll(target);

    expect(onUpdate).not.toHaveBeenCalled();
    target.remove();
  });

  it("ignores a URL hash that names no anchor", () => {
    window.history.replaceState({}, "", "/#nowhere");
    const scrollTo = vi.spyOn(document.documentElement, "scrollTo");
    render(<Spy />);

    act(() => vi.advanceTimersByTime(100));

    expect(scrollTo).not.toHaveBeenCalled();
    expect(activeLinks()).toEqual(["intro link"]);
  });

  it("handles one click once, however often it has re-rendered", () => {
    const onUpdate = vi.fn();
    const { rerender, unmount } = render(<Spy onUpdate={(id) => onUpdate(id)} />);
    rerender(<Spy onUpdate={(id) => onUpdate(id)} />);
    rerender(<Spy onUpdate={(id) => onUpdate(id)} />);

    fireEvent.click(link("usage"));
    expect(onUpdate).toHaveBeenCalledTimes(1);

    const anchor = link("api");
    unmount();
    fireEvent.click(anchor);
    expect(onUpdate).toHaveBeenCalledTimes(1);
  });

  it("goes to the hash once, not again when it is set up anew", () => {
    window.history.replaceState({}, "", "/#usage");
    const scrollTo = vi.spyOn(document.documentElement, "scrollTo");
    const { rerender } = render(<Spy />);
    offsetSections();
    act(() => vi.advanceTimersByTime(100));
    expect(scrollTo).toHaveBeenCalledTimes(1);

    rerender(<Spy offset={10} />);
    act(() => vi.advanceTimersByTime(100));

    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it("writes only the address a scroll settles on, keeping the router's state", () => {
    window.history.replaceState({ key: "kept" }, "", "/");
    const target = sized(document.createElement("div"));
    document.body.append(target);
    const replace = vi.spyOn(window.history, "replaceState");
    render(<Spy targetRef={{ current: target }} />);
    offsetSections();

    for (const top of [310, 600]) {
      target.scrollTop = top;
      fireEvent.scroll(target);
      // The same section again changes nothing.
      fireEvent.scroll(target);
    }
    act(() => vi.advanceTimersByTime(200));

    expect(replace).toHaveBeenCalledExactlyOnceWith({ key: "kept" }, "", "#api");
    target.remove();
  });

  it("drops a pending address when it unmounts", () => {
    const target = sized(document.createElement("div"));
    document.body.append(target);
    const { unmount } = render(<Spy targetRef={{ current: target }} />);
    offsetSections();
    target.scrollTop = 310;
    fireEvent.scroll(target);

    unmount();
    act(() => vi.advanceTimersByTime(200));

    expect(window.location.hash).toBe("");
    target.remove();
  });

  it("ignores clicks that are not on one of its own anchors", () => {
    const onUpdate = vi.fn();
    render(
      <div data-scrollspy-anchor="usage">
        <Spy onUpdate={onUpdate} />
      </div>,
    );
    const anchor = link("intro");

    // The wrapper around the spy is not its anchor, and a text node has no anchor to find.
    fireEvent.click(anchor.parentElement ?? document.body);
    if (anchor.firstChild) fireEvent.click(anchor.firstChild);

    expect(onUpdate).not.toHaveBeenCalled();
  });
});

describe("Scrollspy props", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    window.history.replaceState({}, "", "/");
  });
  afterEach(() => vi.useRealTimers());

  it("forwards its ref and passes div props through", () => {
    const ref = createRef<HTMLDivElement>();
    render(
      <Scrollspy ref={ref} className="flex gap-2" aria-label="On this page">
        <a href="#intro" data-scrollspy-anchor="intro">
          Intro
        </a>
      </Scrollspy>,
    );

    expect(ref.current).toHaveAttribute("data-slot", "scrollspy");
    expect(ref.current).toHaveClass("flex", "gap-2");
    expect(ref.current).toHaveAccessibleName("On this page");
  });

  it("falls back to its own offset when an anchor's cannot be read", () => {
    const target = sized(document.createElement("div"));
    const scrollTo = vi.spyOn(target, "scrollTo");
    render(<Spy targetRef={{ current: target }} offset={10} />);
    offsetSections();
    link("usage").setAttribute("data-scrollspy-offset", "lots");

    fireEvent.click(link("usage"));

    expect(scrollTo).toHaveBeenCalledWith({ top: 290, left: 0, behavior: "smooth" });
  });

  it("throttles scrolls to one now and one trailing, and drops a pending one on unmount", () => {
    const target = sized(document.createElement("div"));
    document.body.append(target);
    const onUpdate = vi.fn();
    const { unmount } = render(<Spy targetRef={{ current: target }} onUpdate={onUpdate} throttleTime={200} history={false} />);
    offsetSections();
    const scroll = (top: number) => {
      target.scrollTop = top;
      fireEvent.scroll(target);
    };

    scroll(310);
    scroll(600);
    scroll(700);
    expect(onUpdate.mock.calls).toEqual([["usage"]]);
    act(() => vi.advanceTimersByTime(200));
    expect(onUpdate.mock.calls).toEqual([["usage"], ["api"]]);

    scroll(0);
    unmount();
    act(() => vi.advanceTimersByTime(500));
    expect(onUpdate.mock.calls).toEqual([["usage"], ["api"]]);
    target.remove();
  });
});
