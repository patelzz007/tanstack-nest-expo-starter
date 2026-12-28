import { Badge } from "@repo/ui/components/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@repo/ui/components/table";
import { CircleCheckIcon } from "lucide-react";
import * as React from "react";

export function TableDo2Example(): React.JSX.Element {
  return (
    <Table className="max-w-xs">
      <TableHeader>
        <TableRow>
          <TableHead>Invoice</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>INV-001</TableCell>
          <TableCell>
            <Badge variant="success-light">
              <CircleCheckIcon aria-hidden="true" />
              Paid
            </Badge>
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );
}
