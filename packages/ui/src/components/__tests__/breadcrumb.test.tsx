import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@repo/ui/components/breadcrumb";
import { render, screen } from "@testing-library/react";
import { createRef } from "react";

const Trail = () => (
  <Breadcrumb>
    <BreadcrumbList>
      <BreadcrumbItem>
        <BreadcrumbLink href="/">Home</BreadcrumbLink>
      </BreadcrumbItem>
      <BreadcrumbSeparator />
      <BreadcrumbItem>
        <BreadcrumbEllipsis />
      </BreadcrumbItem>
      <BreadcrumbSeparator>/</BreadcrumbSeparator>
      <BreadcrumbItem>
        <BreadcrumbPage>Settings</BreadcrumbPage>
      </BreadcrumbItem>
    </BreadcrumbList>
  </Breadcrumb>
);

describe("Breadcrumb", () => {
  it("is a labelled navigation landmark with real links", () => {
    render(<Trail />);

    expect(screen.getByRole("navigation", { name: "breadcrumb" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
  });

  it("marks the current page as text, not a link", () => {
    render(<Trail />);
    const page = screen.getByText("Settings");

    expect(page).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("link", { name: "Settings" })).not.toBeInTheDocument();
  });

  it("hides separators from assistive technology", () => {
    render(<Trail />);

    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText("/")).toHaveAttribute("aria-hidden", "true");
  });
});

describe("Breadcrumb names and variants", () => {
  it("takes a name for the landmark and the ellipsis, and the list's size and scrolling", () => {
    const list = createRef<HTMLOListElement>();
    const link = createRef<HTMLAnchorElement>();
    render(
      <Breadcrumb ariaLabel="Fil d'Ariane">
        <BreadcrumbList ref={list} size="sm" scrollable>
          <BreadcrumbItem>
            <BreadcrumbLink ref={link} href="/">
              Home
            </BreadcrumbLink>
            <BreadcrumbEllipsis label="Plus" />
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>,
    );

    expect(screen.getByRole("navigation", { name: "Fil d'Ariane" })).toBeInTheDocument();
    expect(list.current).toHaveClass("text-xs", "overflow-x-auto");
    expect(link.current).toHaveAttribute("href", "/");
    expect(screen.getByText("Plus")).toBeInTheDocument();
  });
});
