"use client";

// One choice among a few, as every part of the grid offers one (the page size, a filter's column and condition,
// grouping and pivot settings, an import's column map): the kit's Base UI `Select`, never the browser's own select
// element, so the list looks and behaves the same in every browser, follows the tokens, RTL and forced colours, and is
// driven the same way by keyboard (Enter, Space or the arrows open it; typing jumps; Escape closes and returns focus).
// The options are one list that feeds both the closed trigger's label (`items`) and the open list, and a pick hands
// back the option itself, so a caller never parses a value back from text.

import { Select, SelectContent, SelectItem, type SelectOption, SelectTrigger, SelectValue } from "@repo/ui/components/select";
import { cn } from "@repo/ui/lib/utils";
import type * as React from "react";

/** One option of a `DataTableChoice`; a caller may carry more on it (the field or the operator it stands for). */
export interface DataTableChoiceOption {
  readonly value: string;
  readonly label: string;
  /** Shown but not pickable. */
  readonly disabled?: boolean;
}

/** The props of `DataTableChoice`. */
export interface DataTableChoiceProps<TOption extends DataTableChoiceOption> {
  /** The chosen option's value; `null` (or a value no option has) shows the placeholder. */
  readonly value: string | null;
  readonly options: readonly TOption[];
  /** Called with the option picked. */
  readonly onPick: (option: TOption) => void;
  /** The trigger, for focus. */
  readonly ref?: React.Ref<HTMLButtonElement> | undefined;
  /** The trigger's id, for a `<label htmlFor>` that names it. */
  readonly id?: string | undefined;
  /** The trigger's name when no visible label points at it. */
  readonly "aria-label"?: string | undefined;
  readonly "aria-labelledby"?: string | undefined;
  readonly "aria-describedby"?: string | undefined;
  readonly "aria-invalid"?: boolean | undefined;
  /** Shown on the trigger while nothing is chosen. */
  readonly placeholder?: string | undefined;
  /** The trigger's height: `sm` (the grid's toolbars and panels) or `default`. */
  readonly size?: "sm" | "default";
  /** Classes for the trigger (its width, mostly). */
  readonly className?: string | undefined;
  readonly disabled?: boolean | undefined;
  /** Opens the list at once, as a cell editor does when it opens. */
  readonly defaultOpen?: boolean | undefined;
  /** Told when the list opens or closes. */
  readonly onOpenChange?: ((open: boolean) => void) | undefined;
}

/** A change handler that finds the picked option by its value and hands it to `onPick`; nothing for no option. */
export function choicePickHandler<TOption extends DataTableChoiceOption>(
  options: readonly TOption[],
  onPick: (option: TOption) => void,
): (value: string | null) => void {
  return (value: string | null): void => {
    const picked = options.find((option: TOption): boolean => option.value === value);
    if (picked !== undefined) onPick(picked);
  };
}

/** A grid choice on the kit's `Select`: a trigger that shows the chosen option's label, and the list of options. */
export function DataTableChoice<TOption extends DataTableChoiceOption>(props: DataTableChoiceProps<TOption>): React.JSX.Element {
  const { value, options, onPick, placeholder, size = "sm", className, disabled = false } = props;
  const items: readonly SelectOption<string>[] = options.map((option: TOption): SelectOption<string> => ({
    value: option.value,
    label: option.label,
  }));
  const known = options.some((option: TOption): boolean => option.value === value);
  return (
    <Select<string>
      value={known ? value : null}
      items={items}
      size={size}
      disabled={disabled}
      defaultOpen={props.defaultOpen ?? false}
      onOpenChange={(open: boolean): void => props.onOpenChange?.(open)}
      // The DataTable says its changes through its one polite region (ACCESSIBILITY.md); the Select's own would be a
      // second. The picked label still shows on the trigger, which is read as focus returns to it.
      announce={false}
      onValueChange={choicePickHandler(options, onPick)}
    >
      <SelectTrigger
        ref={props.ref}
        id={props.id}
        fullWidth={false}
        aria-label={props["aria-label"]}
        aria-labelledby={props["aria-labelledby"]}
        aria-describedby={props["aria-describedby"]}
        aria-invalid={props["aria-invalid"]}
        className={cn("min-w-0", className)}
      >
        <SelectValue placeholder={placeholder} className="truncate" />
      </SelectTrigger>
      <SelectContent>
        {options.map((option: TOption): React.JSX.Element => (
          <SelectItem key={option.value} value={option.value} disabled={option.disabled ?? false}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
