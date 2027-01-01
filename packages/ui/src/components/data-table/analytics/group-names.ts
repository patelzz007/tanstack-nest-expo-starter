// The names of groups as a person reads them: "Region: North", "Region: (No value)".

import type { GroupKey } from "@repo/ui-kit-logic";
import type { AppliedGroupLevel } from "@repo/ui/internal/data-grid/features/analytics/use-grouped-model";
import type { GroupingLabels } from "@repo/ui/internal/data-grid/features/grouping/grouping-labels";

/** A group key as a person reads it. */
export function keyText(key: GroupKey, labels: GroupingLabels): string {
  switch (key.kind) {
    case "null":
      return labels.noValue;
    case "empty":
      return labels.blank;
    case "value":
      return key.value;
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
