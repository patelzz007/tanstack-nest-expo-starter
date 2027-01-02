// The names of groups as a person reads them: "Region: North", "Region: (No value)".

import type { GroupKey } from "@repo/ui-kit-logic";
import type { AppliedGroupLevel } from "@repo/ui/internal/data-grid/features/analytics/use-grouped-model";
import type { GroupingLabels } from "@repo/ui/internal/data-grid/features/grouping/grouping-labels";

/** A group key as a person reads it, in the grouped view and the pivot alike. */
export function keyText(key: GroupKey, labels: Pick<GroupingLabels, "noValue" | "blank">): string {
  switch (key.kind) {
    case "null":
      return labels.noValue;
    case "empty":
      return labels.blank;
    case "value":
      // Text that is only spaces would draw as nothing: it is named as the empty bucket is.
      return key.value.trim() === "" ? labels.blank : key.value;
  }
}

/** A group's name, such as "Region: North"; a level it does not know is named by its column id. */
export function groupName(
  node: { readonly field: string; readonly key: GroupKey },
  levels: readonly AppliedGroupLevel[],
  labels: GroupingLabels,
): string {
  const level = levels.find((item: AppliedGroupLevel): boolean => item.columnId === node.field);
  return labels.groupName(level?.label ?? node.field, keyText(node.key, labels));
}
