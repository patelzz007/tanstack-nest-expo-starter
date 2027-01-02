import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@repo/ui/components/pagination";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, type SelectOption } from "@repo/ui/components/select";
import * as React from "react";

import {
  PAGINATION_SAMPLE_HREF,
  PAGINATION_PREVIOUS_TEXT,
  PAGINATION_NEXT_TEXT,
  PAGINATION_MORE_PAGES_LABEL,
  PAGINATION_PREVIOUS_LABELS,
  PAGINATION_NEXT_LABELS,
} from "@/features/showcase/examples/pagination/pagination-sample";

const PER_PAGE_OPTIONS: readonly SelectOption<string>[] = [
  { value: "10", label: "10 / page" },
  { value: "20", label: "20 / page" },
  { value: "50", label: "50 / page" },
  { value: "100", label: "100 / page" },
];

export function Pagination15Example(): React.JSX.Element {
  return (
    <Pagination>
      <PaginationContent className="w-full justify-between">
        <PaginationItem>
          <span className="text-sm text-muted-foreground">
            Page <span className="font-medium text-foreground">1</span> of <span className="font-medium text-foreground">10</span>
          </span>
        </PaginationItem>
        <PaginationItem className="flex items-center gap-1">
          <PaginationPrevious href={PAGINATION_SAMPLE_HREF} text={PAGINATION_PREVIOUS_TEXT} labels={PAGINATION_PREVIOUS_LABELS} />
          <PaginationLink href={PAGINATION_SAMPLE_HREF} isActive>
            1
          </PaginationLink>
          <PaginationLink href={PAGINATION_SAMPLE_HREF}>2</PaginationLink>
          <PaginationLink href={PAGINATION_SAMPLE_HREF}>3</PaginationLink>
          <PaginationLink href={PAGINATION_SAMPLE_HREF}>4</PaginationLink>
          <PaginationEllipsis morePagesLabel={PAGINATION_MORE_PAGES_LABEL} />
          <PaginationNext href={PAGINATION_SAMPLE_HREF} text={PAGINATION_NEXT_TEXT} labels={PAGINATION_NEXT_LABELS} />
        </PaginationItem>
        <PaginationItem>
          <Select items={PER_PAGE_OPTIONS} defaultValue="10" ariaLabel="Rows per page">
            <SelectTrigger className="w-28">
              <SelectValue />
            </SelectTrigger>
            {/* The list is wider than this narrow trigger, so it lines up with the trigger's end edge. */}
            <SelectContent align="end">
              {PER_PAGE_OPTIONS.map((option: SelectOption<string>): React.JSX.Element => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}
