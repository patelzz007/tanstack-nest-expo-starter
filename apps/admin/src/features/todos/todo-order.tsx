import { DEFAULT_TODO_ORDER, DEFAULT_TODO_SORT, type SortOrder, type TodoSort } from "@repo/contracts";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@repo/ui/components/select";
import { type JSX, useId } from "react";

/** An order of the todos, as the address has it. */
export interface TodoOrder {
  readonly sort: TodoSort;
  readonly order: SortOrder;
}

/** Every order that the headings of the table can give, in words. Keep them short: they have to fit on a phone. */
const CHOICES: readonly (TodoOrder & { readonly label: string })[] = [
  { label: "Newest first", sort: "createdAt", order: "desc" },
  { label: "Oldest first", sort: "createdAt", order: "asc" },
  { label: "Last changed first", sort: "updatedAt", order: "desc" },
  { label: "Last changed last", sort: "updatedAt", order: "asc" },
  { label: "Title, A to Z", sort: "title", order: "asc" },
  { label: "Title, Z to A", sort: "title", order: "desc" },
  { label: "To do first", sort: "done", order: "asc" },
  { label: "Done first", sort: "done", order: "desc" },
];

/** The value of an order in the list of choices. */
function toValue({ sort, order }: TodoOrder): string {
  return `${sort} ${order}`;
}

/** How the todos arrive when no order is asked for. Choosing it is choosing none, as the third press of a heading does. */
const AS_FETCHED = toValue({ sort: DEFAULT_TODO_SORT, order: DEFAULT_TODO_ORDER });

const ITEMS = CHOICES.map((choice): { value: string; label: string } => ({ value: toValue(choice), label: choice.label }));

interface TodoOrderSelectProps {
  /** Undefined when the todos are as they were fetched. */
  readonly value: TodoOrder | undefined;
  readonly onChange: (order: TodoOrder | undefined) => void;
}

/** Sorts the todos where they are cards, which have no column headings to press. It looks like the filter above it. */
export function TodoOrderSelect({ value, onChange }: TodoOrderSelectProps): JSX.Element {
  const id = useId();

  return (
    <Select<string>
      value={value === undefined ? AS_FETCHED : toValue(value)}
      items={ITEMS}
      onValueChange={(selected): void => {
        for (const choice of CHOICES) {
          if (toValue(choice) === selected) {
            onChange(selected === AS_FETCHED ? undefined : { sort: choice.sort, order: choice.order });
          }
        }
      }}
    >
      <SelectTrigger className="h-9 w-full text-sm" aria-labelledby={id}>
        <span id={id} className="flex min-w-0 items-center gap-1.5">
          <span className="shrink-0 text-muted-foreground">Sort:</span>
          <SelectValue className="truncate font-medium" />
        </span>
      </SelectTrigger>
      <SelectContent>
        {ITEMS.map(({ value: item, label }): JSX.Element => (
          <SelectItem key={item} value={item}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
