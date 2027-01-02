import { Pagination, PaginationContent, PaginationItem, PaginationLink } from "@repo/ui/components/pagination";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, type SelectOption } from "@repo/ui/components/select";
import { ChevronFirstIcon, ChevronLastIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import * as React from "react";

import { PAGINATION_SAMPLE_HREF } from "@/features/showcase/examples/pagination/pagination-sample";

/** Pages 1 to 10: short enough for a select, so no search box. */
const PAGE_OPTIONS: readonly SelectOption<string>[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(
  (page: number): SelectOption<string> => ({ value: String(page), label: `Page ${String(page)}` }),
);

export function Pagination13Example(): React.JSX.Element {
  return (
    <Pagination>
      <PaginationContent>
        <PaginationItem>
          <PaginationLink href={PAGINATION_SAMPLE_HREF} size="icon" aria-label="Go to first page">
            <ChevronFirstIcon className="size-4" />
          </PaginationLink>
        </PaginationItem>
        <PaginationItem>
          <PaginationLink href={PAGINATION_SAMPLE_HREF} size="icon" aria-label="Go to previous page">
            <ChevronLeftIcon className="size-4" />
          </PaginationLink>
        </PaginationItem>
        <PaginationItem>
          <Select items={PAGE_OPTIONS} defaultValue="1" ariaLabel="Go to page">
            <SelectTrigger className="w-26">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_OPTIONS.map((option: SelectOption<string>): React.JSX.Element => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </PaginationItem>
        <PaginationItem>
          <PaginationLink href={PAGINATION_SAMPLE_HREF} size="icon" aria-label="Go to next page">
            <ChevronRightIcon className="size-4" />
          </PaginationLink>
        </PaginationItem>
        <PaginationItem>
          <PaginationLink href={PAGINATION_SAMPLE_HREF} size="icon" aria-label="Go to last page">
            <ChevronLastIcon className="size-4" />
          </PaginationLink>
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}
