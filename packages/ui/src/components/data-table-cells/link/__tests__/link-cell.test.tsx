import { LinkCell } from "@repo/ui/components/data-table-cells/link/link-cell";
import { DATA_TABLE_CELL_DENSITIES } from "@repo/ui/components/data-table-cells/shared/cell-types";
import { cleanup, render, screen } from "@testing-library/react";

import { accessibilityViolations } from "../../../../../test/axe";

interface Supplier {
  readonly name: string;
  readonly site: string;
}

const SUPPLIER: Supplier = { name: "Kedai Runcit", site: "https://kedai.example.com" };

afterEach(() => {
  cleanup();
});

describe("LinkCell", () => {
  it("links to another site with rel set, and announces a new tab", async () => {
    const { container } = render(
      <LinkCell row={SUPPLIER} value={SUPPLIER.name} config={{ hrefFor: (row) => row.site, newTab: true }} />,
    );
    const link = screen.getByRole("link", { name: "Kedai Runcit (opens in a new tab)" });
    expect(link.getAttribute("href")).toBe("https://kedai.example.com/");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("links to a same-site path in the same tab, and to an address", () => {
    render(
      <>
        <LinkCell row={SUPPLIER} value="Orders" config={{ hrefFor: () => "/suppliers/7/orders" }} />
        <LinkCell
          row={SUPPLIER}
          value="x"
          config={{ hrefFor: () => "mailto:sales@kedai.example.com", labelFor: () => "Email" }}
        />
      </>,
    );
    const internal = screen.getByRole("link", { name: "Orders" });
    expect(internal.getAttribute("href")).toBe("/suppliers/7/orders");
    expect(internal.hasAttribute("rel")).toBe(false);
    expect(internal.hasAttribute("target")).toBe(false);
    expect(screen.getByRole("link", { name: "Email" }).getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("never links to an unsafe address: it shows the words as plain text", () => {
    render(<LinkCell row={SUPPLIER} value="Click me" config={{ hrefFor: () => "javascript:alert(document.cookie)" }} />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("Click me").hasAttribute("data-unsafe")).toBe(true);
  });

  it("names empty and unreadable values", () => {
    render(
      <>
        <LinkCell row={SUPPLIER} value={null} config={{ hrefFor: (row) => row.site }} />
        <LinkCell row={SUPPLIER} value={4} config={{ hrefFor: (row) => row.site }} />
      </>,
    );
    expect(screen.getByText("No value")).toBeDefined();
    expect(screen.getByText("Invalid value")).toBeDefined();
  });

  it.each(DATA_TABLE_CELL_DENSITIES)("sizes itself at the %s density and mirrors its icon right to left", (density) => {
    const { container } = render(
      <div dir="rtl">
        <LinkCell row={SUPPLIER} value="Site" config={{ hrefFor: (row) => row.site, newTab: true }} density={density} />
      </div>,
    );
    expect(screen.getByRole("link").className).toContain(density === "compact" ? "text-xs" : "text-sm");
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("rtl:-scale-x-100");
  });
});
