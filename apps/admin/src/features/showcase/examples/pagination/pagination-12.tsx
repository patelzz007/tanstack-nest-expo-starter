import { Pagination, PaginationContent, PaginationItem, PaginationLink } from "@repo/ui/components/pagination";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, type SelectOption } from "@repo/ui/components/select";
import { ChevronFirstIcon, ChevronLastIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import * as React from "react";

import { PAGINATION_SAMPLE_HREF } from "@/features/showcase/examples/pagination/pagination-sample";

const ROWS_PER_PAGE_OPTIONS: readonly SelectOption<string>[] = [
  { value: "10", label: "10" },
  { value: "25", label: "25" },
  { value: "50", label: "50" },
  { value: "100", label: "100" },
];

export function Pagination12Example(): React.JSX.Element {
  // The text beside the select names it, so a screen reader reads "Rows per page, 25".
  const rowsPerPageId = React.useId();
  return (
    <Pagination>
      <PaginationContent className="w-full justify-between">
        <PaginationItem className="flex items-center gap-2">
          <span id={rowsPerPageId} className="text-sm whitespace-nowrap text-muted-foreground">
            Rows per page
          </span>
          <Select items={ROWS_PER_PAGE_OPTIONS} defaultValue="25">
            <SelectTrigger className="w-18" aria-labelledby={rowsPerPageId}>
              <SelectValue />
            </SelectTrigger>
            {/* The list is wider than this narrow trigger, so it lines up with the trigger's start edge. */}
            <SelectContent align="start">
              {ROWS_PER_PAGE_OPTIONS.map((option: SelectOption<string>): React.JSX.Element => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </PaginationItem>
        <PaginationItem className="flex items-center gap-3">
          <span className="text-sm whitespace-nowrap text-muted-foreground">1-25 of 100</span>
          <div className="flex gap-1">
            <PaginationLink href={PAGINATION_SAMPLE_HREF} size="icon" aria-label="Go to first page">
              <ChevronFirstIcon className="size-4" />
            </PaginationLink>
            <PaginationLink href={PAGINATION_SAMPLE_HREF} size="icon" aria-label="Go to previous page">
              <ChevronLeftIcon className="size-4" />
            </PaginationLink>
            <PaginationLink href={PAGINATION_SAMPLE_HREF} size="icon" aria-label="Go to next page">
              <ChevronRightIcon className="size-4" />
            </PaginationLink>
            <PaginationLink href={PAGINATION_SAMPLE_HREF} size="icon" aria-label="Go to last page">
              <ChevronLastIcon className="size-4" />
            </PaginationLink>
          </div>
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}
