import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@repo/ui/components/pagination";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";

const Pager = ({ onNext }: { onNext?: () => void }) => (
  <Pagination>
    <PaginationContent>
      <PaginationItem>
        <PaginationPrevious href="?page=1" />
      </PaginationItem>
      <PaginationItem>
        <PaginationLink href="?page=1">1</PaginationLink>
      </PaginationItem>
      <PaginationItem>
        <PaginationLink href="?page=2" isActive>
          2
        </PaginationLink>
      </PaginationItem>
      <PaginationItem>
        <PaginationEllipsis />
      </PaginationItem>
      <PaginationItem>
        <PaginationNext
          href="?page=3"
          text="Forward"
          onClick={(event) => {
            event.preventDefault();
            onNext?.();
          }}
        />
      </PaginationItem>
    </PaginationContent>
  </Pagination>
);

describe("Pagination", () => {
  it("is a labelled navigation list", () => {
    render(<Pager />);

    expect(screen.getByRole("navigation", { name: "pagination" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
  });

  it("marks only the active page as current and keeps real hrefs", () => {
    render(<Pager />);

    expect(screen.getByText("2").closest("a")).toHaveAttribute("aria-current", "page");
    expect(screen.getByText("1").closest("a")).not.toHaveAttribute("aria-current");
    expect(screen.getByText("1").closest("a")).toHaveAttribute("href", "?page=1");
  });

  it("exposes page controls as links, since they navigate", () => {
    render(<Pager />);

    expect(screen.getByRole("link", { name: "Go to previous page" })).toHaveAttribute("href", "?page=1");
    expect(screen.getByRole("link", { name: "Go to next page" })).toHaveAttribute("href", "?page=3");
  });

  it("runs the click handler of Next and shows custom text", async () => {
    const onNext = vi.fn();
    render(<Pager onNext={onNext} />);

    await userEvent.click(screen.getByText("Forward"));

    expect(onNext).toHaveBeenCalledTimes(1);
  });
});

describe("Pagination names", () => {
  it("takes localised names and forwards refs", () => {
    const previous = createRef<HTMLAnchorElement>();
    const ellipsis = createRef<HTMLSpanElement>();
    render(
      <Pagination aria-label="Seiten" variant="default" state="loading">
        <PaginationPrevious ref={previous} href="?page=1" text="Zurück" labels={{ previousAria: "Vorherige Seite" }} />
        <PaginationEllipsis ref={ellipsis} morePagesLabel="Weitere Seiten" />
        <PaginationNext href="?page=3" text="Weiter" labels={{ nextAria: "Nächste Seite" }} />
      </Pagination>,
    );

    expect(screen.getByRole("navigation", { name: "Seiten" })).toHaveClass("opacity-60");
    expect(previous.current).toHaveAccessibleName("Vorherige Seite");
    expect(ellipsis.current).toHaveTextContent("Weitere Seiten");
    expect(screen.getByRole("link", { name: "Nächste Seite" })).toHaveTextContent("Weiter");
  });
});
