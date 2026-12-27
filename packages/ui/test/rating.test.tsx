import { Rating } from "@repo/ui/components/rating";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const fills = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('[data-slot="rating-star-filled"]'), (star) => star.parentElement?.style.width);

const star = (container: HTMLElement, position: number) => {
  const element = container.querySelectorAll('[data-slot="rating-star-empty"]')[position - 1]?.parentElement;
  if (!element) throw new Error(`no star ${position}`);
  return element;
};

describe("Rating", () => {
  it("fills whole and partial stars for a decimal rating", () => {
    const { container } = render(<Rating rating={2.5} />);

    expect(fills(container)).toEqual(["100%", "100%", "50%", "0%", "0%"]);
  });

  it("honours maxRating and shows the value to one decimal", () => {
    const { container } = render(<Rating rating={7} maxRating={10} showValue />);

    expect(fills(container)).toHaveLength(10);
    expect(screen.getByText("7.0")).toHaveAttribute("data-slot", "rating-value");
  });

  it("previews on hover, restores on leave and reports clicks when editable", async () => {
    const onRatingChange = vi.fn();
    const { container } = render(<Rating rating={1} editable showValue onRatingChange={onRatingChange} />);

    await userEvent.hover(star(container, 4));
    expect(screen.getByText("4.0")).toBeInTheDocument();

    await userEvent.click(star(container, 4));
    expect(onRatingChange).toHaveBeenCalledExactlyOnceWith(4);

    await userEvent.unhover(star(container, 4));
    expect(screen.getByText("1.0")).toBeInTheDocument();
  });

  it("still previews when editable without a change handler", async () => {
    const { container } = render(<Rating rating={1} editable showValue />);

    await userEvent.click(star(container, 3));

    expect(screen.getByText("3.0")).toBeInTheDocument();
  });

  it("ignores hover and click when read-only", async () => {
    const onRatingChange = vi.fn();
    const { container } = render(<Rating rating={2} showValue onRatingChange={onRatingChange} />);

    await userEvent.click(star(container, 5));
    await userEvent.unhover(star(container, 5));

    expect(onRatingChange).not.toHaveBeenCalled();
    expect(screen.getByText("2.0")).toBeInTheDocument();
  });

  it("offers each star as a radio that names itself and says which is chosen", async () => {
    const onRatingChange = vi.fn();
    render(<Rating rating={2} maxRating={3} editable onRatingChange={onRatingChange} />);

    expect(screen.getByRole("radiogroup", { name: "Rating" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "2 stars out of 3" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "3 stars out of 3" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "1 star out of 3" })).toHaveAttribute("tabindex", "-1");

    screen.getByRole("radio", { name: "3 stars out of 3" }).focus();
    await userEvent.keyboard("{Enter}");

    expect(onRatingChange).toHaveBeenCalledExactlyOnceWith(3);
  });

  it("has no radios when read-only, and is named by its value", () => {
    render(<Rating rating={2} />);

    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Rated 2.0 out of 5" })).toBeInTheDocument();
  });
});
