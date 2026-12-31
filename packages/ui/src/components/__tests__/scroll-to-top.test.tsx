import { ScrollToTop } from "@repo/ui/components/scroll-to-top";
import { fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";

/** An app-shell-like scroller: the button must find it by walking up from itself. */
const SCROLLER_STYLE: React.CSSProperties = { overflowY: "auto" };

afterEach((): void => {
  vi.restoreAllMocks();
});

describe("ScrollToTop", () => {
  it("is hidden (and out of the tab order) until the page scrolls past the threshold", (): void => {
    render(<ScrollToTop />);
    const button = screen.getByRole("button", { hidden: true });
    expect(button.getAttribute("aria-hidden")).toBe("true");
    expect(button.getAttribute("tabindex")).toBe("-1");
    expect(button.getAttribute("aria-label")).toBe("Scroll to top");
  });

  it("follows its scroll container's position when uncontrolled, and reports each crossing", (): void => {
    const onVisibleChange = vi.fn();
    render(
      <div data-testid="scroller" style={SCROLLER_STYLE}>
        <ScrollToTop threshold={100} onVisibleChange={onVisibleChange} />
      </div>,
    );
    const scroller = screen.getByTestId("scroller");

    Object.defineProperty(scroller, "scrollTop", { value: 200, configurable: true });
    fireEvent.scroll(scroller);

    expect(screen.getByRole("button").dataset.visible).toBe("");
    expect(onVisibleChange).toHaveBeenLastCalledWith(true);

    // Further down, still past the threshold: nothing new to report.
    Object.defineProperty(scroller, "scrollTop", { value: 300, configurable: true });
    fireEvent.scroll(scroller);
    expect(onVisibleChange).toHaveBeenCalledTimes(2);
  });

  it("follows the window when no element scrolls", (): void => {
    const onVisibleChange = vi.fn();
    render(<ScrollToTop threshold={100} onVisibleChange={onVisibleChange} />);
    vi.spyOn(window, "scrollY", "get").mockReturnValue(250);

    fireEvent.scroll(window);

    expect(onVisibleChange).toHaveBeenLastCalledWith(true);
  });

  it("lets a parent control visibility", (): void => {
    render(<ScrollToTop visible label="Back to top" />);
    const button = screen.getByRole("button", { name: "Back to top" });
    expect(button.dataset.visible).toBe("");
  });

  it("runs a caller's onClick and scrolls the detected container to the top", (): void => {
    const onClick = vi.fn();
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation((): void => undefined);
    render(<ScrollToTop visible onClick={onClick} behavior="auto" />);

    fireEvent.click(screen.getByRole("button"));

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "auto" });
  });

  it("forwards its ref to the button", (): void => {
    const ref = React.createRef<HTMLElement>();
    render(<ScrollToTop ref={ref} />);
    expect(ref.current?.dataset.slot).toBe("scroll-to-top");
  });
});
