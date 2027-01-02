import {
  type PermissionRole,
  PermissionRoleSchema,
  type RolePermissionRow,
  RolePermissionRowSchema,
} from "@repo/contracts/showcase";
import { Checkbox } from "@repo/ui/components/checkbox";
import { DataTable, type DataTableColumnDef } from "@repo/ui/components/data-table";
import * as React from "react";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";

import { type RowChangesCommand, useRowChanges } from "./data-table-extra-shared";
import { DataTableFrame } from "./data-table-frame";

type Role = PermissionRole;
const ROLES: readonly Role[] = PermissionRoleSchema.options;

const ROLE_NAMES: Readonly<Record<Role, string>> = { viewer: "Viewer", editor: "Editor", admin: "Admin", owner: "Owner" };

/** One permission, and whether each role holds it: one field a role, as the API keeps it. */
type PermissionRow = RolePermissionRow;

/** The API's permissions, which only this recipe changes. */
export const PERMISSIONS_DATASET = "role-permissions";

/** The command that grants a role one permission, or withdraws it: a change of that role's field on the API. */
export function grantCommand(permissionId: string, role: Role, granted: boolean): RowChangesCommand {
  return {
    type: "showcase.change-rows",
    commandId: crypto.randomUUID(),
    changes: [
      { datasetId: PERMISSIONS_DATASET, rowId: permissionId, columnId: role, changes: { [role]: granted }, version: null },
    ],
  };
}

/** The owner holds every permission; their column is shown but cannot be changed, so nobody locks the owner out. */
const LOCKED_ROLE: Role = "owner";

interface GrantCellProps {
  readonly row: PermissionRow;
  readonly role: Role;
  readonly onToggle: (permissionId: string, role: Role, granted: boolean) => void;
}

/** The tick where a permission meets a role; the owner's is shown but cannot be changed. */
function GrantCell({ row, role, onToggle }: GrantCellProps): React.JSX.Element {
  const handleChange = React.useCallback(
    (checked: boolean): void => {
      onToggle(row.id, role, checked);
    },
    [onToggle, row.id, role],
  );
  return (
    <div className="flex justify-center">
      <Checkbox
        checked={row[role]}
        disabled={role === LOCKED_ROLE}
        onCheckedChange={handleChange}
        aria-label={`${ROLE_NAMES[role]} can ${row.permission.toLowerCase()}`}
      />
    </div>
  );
}

/** A row's stable id. */
function getPermissionId(row: PermissionRow): string {
  return row.id;
}

/** Column lines, so each role reads as its own column of ticks. */
const GRID_LINES = "[&_td]:border-e [&_th]:border-e [&_td:last-child]:border-e-0 [&_th:last-child]:border-e-0";

/** Area and permission, then one checkbox column per role. */
function permissionColumns(onToggle: GrantCellProps["onToggle"]): readonly DataTableColumnDef<PermissionRow>[] {
  return [
    { accessorKey: "area", header: "Area", size: 110 },
    { accessorKey: "permission", header: "Permission", size: 200 },
    ...ROLES.map((role): DataTableColumnDef<PermissionRow> => ({
      id: role,
      header: ROLE_NAMES[role],
      size: 100,
      meta: { align: "center" },
      cell: ({ row }): React.JSX.Element => <GrantCell row={row.original} role={role} onToggle={onToggle} />,
    })),
  ];
}

/**
 * Recipe: a permissions matrix. Each row is a permission and each column a role, with a checkbox where they meet.
 * A tick is a change of the role's field on the API, and the table reads the grants back; the owner column is locked
 * on, and the API refuses a change of it too. The table itself knows nothing of roles.
 */
export function DataTableRecipePermissionsMatrix(): React.JSX.Element {
  const source = useShowcaseDatasetSource(PERMISSIONS_DATASET, RolePermissionRowSchema);
  const changes = useRowChanges();

  const handleToggle = React.useCallback(
    (permissionId: string, role: Role, granted: boolean): void => {
      void changes.execute(grantCommand(permissionId, role, granted), {});
    },
    [changes],
  );

  // Built once: the engine rebuilds its columns whenever this array changes.
  const columns = React.useMemo(
    (): readonly DataTableColumnDef<PermissionRow>[] => permissionColumns(handleToggle),
    [handleToggle],
  );

  return (
    <DataTableFrame title="Permissions" description="Who can do what. The owner always holds every permission.">
      <DataTable source={source} columns={columns} getRowId={getPermissionId} aria-label="Permissions" className={GRID_LINES} />
    </DataTableFrame>
  );
}
