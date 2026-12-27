"use client";

import { ButtonGroup } from "@repo/ui/components/button-group";
import { Input } from "@repo/ui/components/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@repo/ui/components/select";
import { cn } from "cn";

const completed = { value: "2", label: "Completed", color: "bg-green-500" };

const statuses = [
  { value: "1", label: "In Progress", color: "bg-violet-500" },
  completed,
  { value: "3", label: "Pending", color: "bg-primary" },
  { value: "4", label: "Cancelled", color: "bg-yellow-500" },
  { value: "5", label: "Rejected", color: "bg-destructive" },
];

export function Pattern(): React.JSX.Element {
  return (
    <ButtonGroup className="max-w-xs">
      <Select defaultValue={completed} items={statuses.map((option) => ({ value: option, label: option.label }))}>
        <SelectTrigger className="min-w-36" aria-label="Status">
          <SelectValue>
            {(item: (typeof statuses)[number]) => (
              <span className="flex items-center gap-2">
                <span className={cn("size-1.5 rounded-full", item?.color)} />
                <span>{item?.label}</span>
              </span>
            )}
          </SelectValue>
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          <SelectGroup>
            {statuses.map((status) => (
              <SelectItem key={status.value} value={status}>
                <span className="flex items-center gap-2">
                  <span className={cn("size-1.5 rounded-full", status.color)} />
                  <span>{status.label}</span>
                </span>
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      <Input placeholder="Search tasks..." />
    </ButtonGroup>
  );
}
