import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";
import { render, screen } from "@testing-library/react";
import * as React from "react";

describe("Table", () => {
  it("builds a captioned table with column headers and footer rows", () => {
    render(
      <Table>
        <TableCaption>Invoices</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>Number</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow data-state="selected">
            <TableCell>INV-1</TableCell>
          </TableRow>
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell>Total</TableCell>
          </TableRow>
        </TableFooter>
      </Table>,
    );

    expect(screen.getByRole("table", { name: "Invoices" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Number" })).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(3);
    expect(screen.getByRole("row", { name: "INV-1" })).toHaveAttribute("data-state", "selected");
  });

  it("wraps the table so wide content scrolls horizontally", () => {
    render(<Table />);

    expect(screen.getByRole("table").parentElement).toHaveClass("overflow-x-auto");
  });

  it("takes a size and a state, and hands each element its ref", () => {
    const table = React.createRef<HTMLTableElement>();
    const row = React.createRef<HTMLTableRowElement>();
    render(
      <Table ref={table} size="sm" state="loading">
        <TableBody>
          <TableRow ref={row}>
            <TableCell>INV-1</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );

    expect(table.current).toHaveClass("text-xs");
    expect(table.current?.parentElement).toHaveClass("opacity-60");
    expect(row.current).toBe(screen.getByRole("row"));
  });
});
