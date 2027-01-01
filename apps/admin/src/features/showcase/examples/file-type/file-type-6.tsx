import { type FileTypeFileRow, FileTypeFileRowSchema } from "@repo/contracts/showcase";
import { itemAt, PLATFORM_DISPLAY_REGION } from "@repo/ui-kit-logic";
import { DataTable, sorting, type DataTableColumnDef, type GridColumnMeta, type GridState } from "@repo/ui/components/data-table";
import { FileType, getFileType } from "@repo/ui/components/file-type";
import { formatEpochMs } from "@repo/ui/lib/format/date-time";
import type * as React from "react";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";
import { rankedWith, useOrderedShowcaseSource } from "@/features/showcase/application/showcase-ordered-source";

/**
 * One folder or file: the API's `file-type-files` dataset. A folder counts its `items` and has no `size` (so the size
 * column sorts it last); a file has its `size` in bytes. `type` is what the Type column shows.
 */
export type FileItem = FileTypeFileRow;

/** The API's dataset of the files. */
const FILES_DATASET = "file-type-files";
/** The table has no pager: every file is read, up to this many. */
const FILE_LIMIT = 100;

/** A sort by name keeps the folders together: the API sorts by the folder rank first, the same way round as the name. */
const FOLDERS_WITH_NAME = rankedWith("name", "folderRank");

/**
 * The file type a row shows. A folder name is not a file name: "v2.1 exports" would resolve to a "1 exports"
 * extension, so folders never go through getFileType.
 */
function fileTypeOf(file: FileItem): string {
  return file.kind === "folder" ? "folder" : getFileType(file.name);
}

const UNITS: readonly string[] = ["B", "KB", "MB", "GB"];
const BYTES_PER_UNIT = 1024;
const sizeNumber = new Intl.NumberFormat("en-MY", { maximumFractionDigits: 1 });

/** A byte count in the largest unit that keeps it at 1 or more, such as "2.4 MB". */
export function formatBytes(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= BYTES_PER_UNIT && unit < UNITS.length - 1) {
    value /= BYTES_PER_UNIT;
    unit += 1;
  }
  return `${sizeNumber.format(value)} ${itemAt(UNITS, unit, "")}`;
}

/** The file's name, with its file-type icon. */
function NameCell({ file }: { readonly file: FileItem }): React.JSX.Element {
  // The name already reads its extension, so a file's icon is hidden. A
  // folder name says nothing about what the row is, so the folder icon keeps
  // its "Folder" name.
  return (
    <div className="flex min-w-0 items-center gap-2">
      <FileType type={fileTypeOf(file)} size="mini" aria-hidden={file.kind === "folder" ? undefined : true} />
      <span className="truncate font-medium" title={file.name}>
        {file.name}
      </span>
    </div>
  );
}

/** A file's size, or how many items a folder holds (none, when the folder does not say). */
export function SizeCell({ file }: { readonly file: FileItem }): React.JSX.Element {
  return file.size === null ? (
    <span className="text-muted-foreground">{String(file.items ?? 0)} items</span>
  ) : (
    <>{formatBytes(file.size)}</>
  );
}

/** The row's id. */
function fileId(row: FileItem): string {
  return row.id;
}

/** Figures sit at the end of their column, under a header that ends there too. */
const END: GridColumnMeta = { align: "end" };

// A module constant: the table rebuilds its columns whenever this array changes.
const COLUMNS: readonly DataTableColumnDef<FileItem>[] = [
  {
    accessorKey: "name",
    header: "Name",
    cell: ({ row }): React.JSX.Element => <NameCell file={row.original} />,
    size: 300,
    enableHiding: false,
  },
  { accessorKey: "type", header: "Type", size: 130 },
  {
    // A folder has no size, so it sorts last either way: the API puts empty values last.
    accessorKey: "size",
    header: "Size",
    cell: ({ row }): React.JSX.Element => <SizeCell file={row.original} />,
    size: 100,
    meta: END,
  },
  {
    accessorKey: "modifiedAtEpochMs",
    header: "Modified",
    cell: ({ row }): React.JSX.Element => <>{formatEpochMs(row.original.modifiedAtEpochMs, "date", PLATFORM_DISPLAY_REGION)}</>,
    size: 130,
  },
  { accessorKey: "owner", header: "Owner", size: 140 },
];

/** Click a header to sort; a third click returns to the listed order. At module scope: read once, at mount. */
const FEATURES = [sorting()];
/** Sorted by name to start with, every file in one read. */
const BY_NAME: Partial<GridState> = {
  sorting: [{ id: "name", desc: false }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: FILE_LIMIT },
};

/**
 * A file browser: every file shows, with no pager, folders first. The API sorts: by name, the folders lead a rising sort
 * and trail a falling one.
 */
export function FileType6Example(): React.JSX.Element {
  const source = useOrderedShowcaseSource(useShowcaseDatasetSource(FILES_DATASET, FileTypeFileRowSchema), FOLDERS_WITH_NAME);
  return (
    <DataTable
      source={source}
      columns={COLUMNS}
      getRowId={fileId}
      features={FEATURES}
      initialState={BY_NAME}
      aria-label="Files"
    />
  );
}
