import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "@repo/ui/components/carousel";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";

// jsdom has no layout, so Embla can never scroll; fake its API with a slide index.
const embla = vi.hoisted(() => {
  type Listener = (api: object) => void;
  const listeners = { select: new Set<Listener>(), reInit: new Set<Listener>() };
  const state = { index: 0, axis: "", ready: true };
  const api = {
    canScrollPrev: () => state.index > 0,
    canScrollNext: () => state.index < 2,
    scrollPrev: () => {
      state.index -= 1;
      listeners.select.forEach((listener) => listener(api));
    },
    scrollNext: () => {
      state.index += 1;
      listeners.select.forEach((listener) => listener(api));
    },
    on: (event: "select" | "reInit", listener: Listener) => listeners[event].add(listener),
    off: (event: "select" | "reInit", listener: Listener) => listeners[event].delete(listener),
  };
  return { api, state, listeners };
});

vi.mock("embla-carousel-react", () => ({
  default: (options: { axis: string }) => {
    embla.state.axis = options.axis;
    return [() => {}, embla.state.ready ? embla.api : undefined];
  },
}));

const Slides = ({ orientation }: { orientation?: "horizontal" | "vertical" }) => (
  <Carousel aria-label="Photos" orientation={orientation}>
    <CarouselContent>
      <CarouselItem>One</CarouselItem>
      <CarouselItem>Two</CarouselItem>
      <CarouselItem>Three</CarouselItem>
    </CarouselContent>
    <CarouselPrevious />
    <CarouselNext />
  </Carousel>
);

const previous = () => screen.getByRole("button", { name: "Previous slide" });
const next = () => screen.getByRole("button", { name: "Next slide" });

describe("Carousel", () => {
  beforeEach(() => {
    embla.state.index = 0;
    embla.state.ready = true;
    embla.listeners.select.clear();
    embla.listeners.reInit.clear();
  });

  it("exposes a carousel region with slides", () => {
    render(<Slides />);

    expect(screen.getByRole("region", { name: "Photos" })).toHaveAttribute("aria-roledescription", "carousel");
    expect(screen.getAllByRole("group")).toHaveLength(3);
  });

  it("enables the buttons only where there is somewhere to go", async () => {
    render(<Slides />);
    expect(previous()).toBeDisabled();

    await userEvent.click(next());
    expect(previous()).toBeEnabled();
    await userEvent.click(next());

    expect(next()).toBeDisabled();
    expect(embla.state.index).toBe(2);
  });

  it("scrolls with the arrow keys", async () => {
    render(<Slides />);
    await userEvent.click(next());

    await userEvent.keyboard("{ArrowLeft}");
    expect(embla.state.index).toBe(0);
    await userEvent.keyboard("{ArrowRight}");
    expect(embla.state.index).toBe(1);
  });

  it("switches Embla to the y axis when vertical", () => {
    render(<Slides orientation="vertical" />);

    expect(embla.state.axis).toBe("y");
  });

  it("uses the up and down keys when vertical and ignores other keys", async () => {
    render(<Slides orientation="vertical" />);
    await userEvent.click(next());

    await userEvent.keyboard("{ArrowUp}");
    expect(embla.state.index).toBe(0);
    await userEvent.keyboard("{ArrowDown}");
    await userEvent.keyboard("{ArrowRight}{Home}");
    expect(embla.state.index).toBe(1);
  });

  it("hands the Embla API to the caller", () => {
    const setApi = vi.fn();
    render(<Carousel setApi={setApi} />);

    expect(setApi).toHaveBeenCalledWith(embla.api);
  });

  it("keeps both buttons disabled and ignores keys until Embla is ready", async () => {
    embla.state.ready = false;
    const setApi = vi.fn();
    render(
      <Carousel setApi={setApi}>
        <CarouselPrevious />
        <CarouselNext />
      </Carousel>,
    );

    expect(previous()).toBeDisabled();
    expect(next()).toBeDisabled();
    fireEvent.keyDown(screen.getByRole("region"), { key: "ArrowLeft" });
    fireEvent.keyDown(screen.getByRole("region"), { key: "ArrowRight" });
    expect(embla.state.index).toBe(0);
    expect(setApi).not.toHaveBeenCalled();
  });

  it("removes every Embla listener on unmount", () => {
    const { unmount } = render(<Slides />);

    unmount();

    expect(embla.listeners.select.size).toBe(0);
    expect(embla.listeners.reInit.size).toBe(0);
  });

  it("refuses to render a part outside a Carousel", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => render(<CarouselItem />)).toThrow("useCarousel must be used within a <Carousel />");
  });
});

describe("Carousel on the server", () => {
  it("renders with both controls disabled, since nothing can scroll yet", () => {
    const html = renderToString(
      <Carousel>
        <CarouselContent>
          <CarouselItem>One</CarouselItem>
        </CarouselContent>
        <CarouselPrevious />
        <CarouselNext />
      </Carousel>,
    );

    expect(html).toContain("One");
    expect(html.match(/ disabled=""/g)).toHaveLength(2);
  });
});
