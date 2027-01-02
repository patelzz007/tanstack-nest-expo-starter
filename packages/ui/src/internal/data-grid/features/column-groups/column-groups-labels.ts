// The column-groups feature's copy, in English by default; a grid passes its own through `columnGroups({ labels })`.

/** The copy of the column-groups feature. */
export interface ColumnGroupsLabels {
  /** The toggle's accessible name while the group is open, such as "Collapse Money". */
  readonly collapse: (group: string) => string;
  /** The toggle's accessible name while the group is collapsed, such as "Expand Money". */
  readonly expand: (group: string) => string;
  /** The announcement after a group collapsed. */
  readonly collapsed: (group: string) => string;
  /** The announcement after a group expanded. */
  readonly expanded: (group: string) => string;
}

/** The English copy. */
export const DEFAULT_COLUMN_GROUPS_LABELS: ColumnGroupsLabels = {
  collapse: (group: string): string => `Collapse ${group}`,
  expand: (group: string): string => `Expand ${group}`,
  collapsed: (group: string): string => `${group} collapsed to one column`,
  expanded: (group: string): string => `${group} expanded`,
};
