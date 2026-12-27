import { AspectRatio } from "@repo/ui/components/aspect-ratio";
import { render, screen } from "@testing-library/react";
import { createRef } from "react";

describe("AspectRatio", () => {
  it("exposes the ratio to CSS and applies the aspect class", () => {
    render(
      <AspectRatio ratio={16 / 9} className="w-40" data-testid="frame">
        <img src="/cover.png" alt="Cover" />
      </AspectRatio>,
    );
    const frame = screen.getByTestId("frame");

    expect(frame.style.getPropertyValue("--ratio")).toBe(String(16 / 9));
    expect(frame).toHaveClass("aspect-(--ratio)", "w-40");
    expect(frame).toContainElement(screen.getByRole("img", { name: "Cover" }));
  });

  it("updates the ratio when the prop changes", () => {
    const { rerender } = render(<AspectRatio ratio={1} data-testid="frame" />);
    rerender(<AspectRatio ratio={4} data-testid="frame" />);

    expect(screen.getByTestId("frame").style.getPropertyValue("--ratio")).toBe("4");
  });
});

describe("AspectRatio ref and style", () => {
  it("forwards its ref and keeps the caller's style beside the ratio", () => {
    const ref = createRef<HTMLDivElement>();
    render(<AspectRatio ref={ref} ratio={2} style={{ width: "10px" }} />);

    expect(ref.current?.style.width).toBe("10px");
    expect(ref.current?.style.getPropertyValue("--ratio")).toBe("2");
  });
});
