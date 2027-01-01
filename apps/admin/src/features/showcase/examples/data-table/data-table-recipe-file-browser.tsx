import type { GridFilterGroup } from "@repo/contracts";
import { type FileEntryRow, FileEntryRowSchema } from "@repo/contracts/showcase";
import { itemAt, PLATFORM_DISPLAY_REGION } from "@repo/ui-kit-logic";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@repo/ui/components/breadcrumb";
import { Button } from "@repo/ui/components/button";
import { DataTable, sorting, type DataTableColumnDef, type GridState } from "@repo/ui/components/data-table";
import { formatEpochMs } from "@repo/ui/lib/format/date-time";
import { File, FileImage, FileText, Folder } from "lucide-react";
import * as React from "react";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";
import { rankedFirst, useOrderedShowcaseSource } from "@/features/showcase/application/showcase-ordered-source";
import { useScopedShowcaseSource } from "@/features/showcase/application/showcase-scoped-source";

import { DataTableFrame } from "./data-table-frame";

/** One entry of a folder: the API's `file-entries` dataset, one row per folder or file, each naming the folder it is in. */
type FileEntry = FileEntryRow;

/** The API's dataset of the shared drive. */
const FILES_DATASET = "file-entries";

/** A folder on the open path: its id, to read what it holds, and its name, for the breadcrumb. */
export interface OpenFolder {
  readonly id: string;
  readonly name: string;
}

/** The entries of the open folder: those whose `parentId` is its id, or, at the top of the drive, those with none. */
export function folderScope(path: readonly OpenFolder[]): GridFilterGroup {
  const open = path.at(-1);
  return {
    kind: "group",
    combinator: "and",
    children: [
      open === undefined
        ? { kind: "condition", field: "parentId", operator: "isEmpty" }
        : { kind: "condition", field: "parentId", operator: "eq", value: open.id },
    ],
  };
}

/** Folders first, whichever way a column is sorted: the API sorts by the folder rank before the table's own sort. */
const FOLDERS_FIRST = rankedFirst("folderRank");

const BYTES_PER_UNIT = 1024;
const SIZE_UNITS: readonly string[] = ["B", "KB", "MB", "GB"];

/** A byte count as `482 KB` or `68.1 MB`; folders show a dash. */
export function formatFileSize(entry: FileEntry): string {
  if (entry.kind === "folder") {
    return "–";
  }
  let size = entry.sizeBytes;
  let unit = 0;
  while (size >= BYTES_PER_UNIT && unit < SIZE_UNITS.length - 1) {
    size /= BYTES_PER_UNIT;
    unit += 1;
  }
  return `${unit === 0 ? String(size) : size.toFixed(1)} ${itemAt(SIZE_UNITS, unit, "")}`;
}

const KIND_ICON: Readonly<Record<FileEntry["kind"], typeof File>> = {
  folder: Folder,
  document: FileText,
  image: FileImage,
  other: File,
};

/** A row's stable id. */
function getEntryId(entry: FileEntry): string {
  return entry.id;
}

/** What an empty folder says instead of rows. */
const EMPTY_FOLDER = (
  <div className="flex flex-col items-center gap-1 py-6 text-center">
    <Folder className="size-6 text-muted-foreground" aria-hidden="true" />
    <p className="font-medium">This folder is empty</p>
    <p className="text-sm text-muted-foreground">Files you add here will show up in this list.</p>
  </div>
);

/** Sorting by a header; the list opens sorted by name. At module scope: the table reads its features once. */
const FEATURES = [sorting()];
/** The most entries one folder shows: the table has no pager, so a folder is read whole, up to this many. */
const FOLDER_LIMIT = 100;
const BY_NAME: Partial<GridState> = {
  sorting: [{ id: "name", desc: false }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: FOLDER_LIMIT },
};

/** An entry's name with its icon. A folder's name is a button that opens it. */
function EntryName({
  entry,
  onOpen,
}: {
  readonly entry: FileEntry;
  readonly onOpen: (folder: OpenFolder) => void;
}): React.JSX.Element {
  const Icon = KIND_ICON[entry.kind];
  const handleClick = React.useCallback((): void => {
    onOpen({ id: entry.id, name: entry.name });
  }, [entry.id, entry.name, onOpen]);
  if (entry.kind !== "folder") {
    return (
      <span className="flex items-center gap-2">
        <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
        <span className="truncate">{entry.name}</span>
      </span>
    );
  }
  return (
    <Button variant="link" size="sm" className="h-auto gap-2 p-0 text-foreground" onClick={handleClick}>
      <Icon className="size-4 text-primary" aria-hidden="true" />
      <span className="truncate">{entry.name}</span>
    </Button>
  );
}

/** The columns; a folder's name opens it through `onOpen`. */
function fileColumns(onOpen: (folder: OpenFolder) => void): readonly DataTableColumnDef<FileEntry>[] {
  return [
    {
      accessorKey: "name",
      header: "Name",
      size: 300,
      cell: ({ row }): React.JSX.Element => <EntryName entry={row.original} onOpen={onOpen} />,
    },
    {
      accessorKey: "sizeBytes",
      header: "Size",
      size: 110,
      meta: { align: "end" },
      cell: ({ row }): string => formatFileSize(row.original),
    },
    {
      accessorKey: "modifiedEpochMs",
      header: "Modified",
      size: 150,
      cell: ({ row }): string => formatEpochMs(row.original.modifiedEpochMs, "date", PLATFORM_DISPLAY_REGION),
    },
  ];
}

/** The path as a breadcrumb: every folder but the open one is a button that walks back up to it. */
function FileCrumbs({
  folders,
  onClimb,
}: {
  readonly folders: readonly OpenFolder[];
  readonly onClimb: (event: React.MouseEvent<HTMLButtonElement>) => void;
}): React.JSX.Element {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          {folders.length === 0 ? (
            <BreadcrumbPage>Files</BreadcrumbPage>
          ) : (
            <BreadcrumbLink
              render={
                <Button variant="link" size="sm" className="h-auto p-0" data-depth={0} onClick={onClimb}>
                  Files
                </Button>
              }
            />
          )}
        </BreadcrumbItem>
        {folders.map((folder, index) => {
          const isLast = index === folders.length - 1;
          return (
            <React.Fragment key={folder.id}>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                {isLast ? (
                  <BreadcrumbPage>{folder.name}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink
                    render={
                      <Button variant="link" size="sm" className="h-auto p-0" data-depth={index + 1} onClick={onClimb}>
                        {folder.name}
                      </Button>
                    }
                  />
                )}
              </BreadcrumbItem>
            </React.Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

/**
 * Recipe: a file browser. A folder's name opens it; the breadcrumb above the table walks back up. The API reads one
 * folder at a time (the open folder is a scope joined to the table's query) and keeps the folders first whichever way a
 * column sorts, so the browser neither filters nor sorts.
 */
export function DataTableRecipeFileBrowser(): React.JSX.Element {
  const [path, setPath] = React.useState<readonly OpenFolder[]>([]);
  const scope = React.useMemo((): GridFilterGroup => folderScope(path), [path]);
  const source = useScopedShowcaseSource(
    useOrderedShowcaseSource(useShowcaseDatasetSource(FILES_DATASET, FileEntryRowSchema), FOLDERS_FIRST),
    scope,
  );

  const handleOpen = React.useCallback((folder: OpenFolder): void => {
    setPath((current) => [...current, folder]);
  }, []);

  // One delegated handler for every crumb: it reads how deep to go off the pressed link.
  const handleClimb = React.useCallback((event: React.MouseEvent<HTMLButtonElement>): void => {
    const depth = Number(event.currentTarget.dataset.depth);
    setPath((current) => current.slice(0, depth));
  }, []);

  // Built once: the engine rebuilds its columns whenever this array changes.
  const columns = React.useMemo((): readonly DataTableColumnDef<FileEntry>[] => fileColumns(handleOpen), [handleOpen]);

  return (
    <DataTableFrame title="Files" description="A shared drive: open a folder by its name, walk back up from the path.">
      <FileCrumbs folders={path} onClimb={handleClimb} />
      <DataTable
        source={source}
        columns={columns}
        getRowId={getEntryId}
        aria-label="Files"
        features={FEATURES}
        initialState={BY_NAME}
        emptyMessage={EMPTY_FOLDER}
      />
    </DataTableFrame>
  );
}
