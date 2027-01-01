import { itemAt, PLATFORM_DISPLAY_REGION, utcEpochMs } from "@repo/ui-kit-logic";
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

import { DataTableFrame } from "./data-table-frame";
/** One entry of a folder. A folder holds entries; a file has a size. */
interface FileEntry {
  readonly id: string;
  readonly name: string;
  readonly kind: "folder" | "document" | "image" | "other";
  readonly sizeBytes: number;
  readonly modifiedEpochMs: number;
  readonly children?: readonly FileEntry[];
}

const YEAR = 2026;
const MONTH = 11;

export const FILE_TREE: readonly FileEntry[] = [
  {
    id: "contracts",
    name: "Contracts",
    kind: "folder",
    sizeBytes: 0,
    modifiedEpochMs: utcEpochMs(YEAR, MONTH, 14),
    children: [
      {
        id: "contracts-acme",
        name: "Acme master agreement.pdf",
        kind: "document",
        sizeBytes: 482_113,
        modifiedEpochMs: utcEpochMs(YEAR, MONTH, 14),
      },
      { id: "contracts-2025", name: "2025", kind: "folder", sizeBytes: 0, modifiedEpochMs: utcEpochMs(YEAR, 1, 9), children: [] },
    ],
  },
  {
    id: "brand",
    name: "Brand",
    kind: "folder",
    sizeBytes: 0,
    modifiedEpochMs: utcEpochMs(YEAR, MONTH, 2),
    children: [
      { id: "brand-logo", name: "logo.svg", kind: "image", sizeBytes: 8_204, modifiedEpochMs: utcEpochMs(YEAR, MONTH, 2) },
      {
        id: "brand-guide",
        name: "Brand guide.pdf",
        kind: "document",
        sizeBytes: 2_310_771,
        modifiedEpochMs: utcEpochMs(YEAR, 10, 28),
      },
    ],
  },
  { id: "readme", name: "README.md", kind: "document", sizeBytes: 3_120, modifiedEpochMs: utcEpochMs(YEAR, MONTH, 17) },
  { id: "photo", name: "Team offsite.jpg", kind: "image", sizeBytes: 4_812_002, modifiedEpochMs: utcEpochMs(YEAR, 9, 30) },
  { id: "archive", name: "export-backup.zip", kind: "other", sizeBytes: 71_404_118, modifiedEpochMs: utcEpochMs(YEAR, 8, 1) },
];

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

/** Walks a path of folder ids down from the root, returning the entries of the last folder (the root's when the path is empty). */
export function entriesAt(root: readonly FileEntry[], path: readonly string[]): readonly FileEntry[] {
  return path.reduce<readonly FileEntry[]>((entries, id) => entries.find((entry) => entry.id === id)?.children ?? [], root);
}

/** The folders a path passes through, for the breadcrumb. */
export function foldersOnPath(root: readonly FileEntry[], path: readonly string[]): readonly FileEntry[] {
  const folders: FileEntry[] = [];
  let entries = root;
  for (const id of path) {
    const folder = entries.find((entry) => entry.id === id);
    if (folder === undefined) {
      break;
    }
    folders.push(folder);
    entries = folder.children ?? [];
  }
  return folders;
}

/**
 * Folders first, whichever way the column is sorted. TanStack flips a column's result for a descending sort, so the
 * folder rule is pre-flipped to cancel that out and stay on top.
 */
export function compareFoldersFirst(left: FileEntry, right: FileEntry, descending: boolean): number {
  const leftFolder = left.kind === "folder" ? 0 : 1;
  const rightFolder = right.kind === "folder" ? 0 : 1;
  if (leftFolder !== rightFolder) {
    return descending ? rightFolder - leftFolder : leftFolder - rightFolder;
  }
  return left.name.localeCompare(right.name);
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
const BY_NAME: Partial<GridState> = { sorting: [{ id: "name", desc: false }] };

/** An entry's name with its icon. A folder's name is a button that opens it. */
function EntryName({ entry, onOpen }: { readonly entry: FileEntry; readonly onOpen: (id: string) => void }): React.JSX.Element {
  const Icon = KIND_ICON[entry.kind];
  const handleClick = React.useCallback((): void => {
    onOpen(entry.id);
  }, [entry.id, onOpen]);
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
function fileColumns(onOpen: (id: string) => void): readonly DataTableColumnDef<FileEntry>[] {
  return [
    {
      accessorKey: "name",
      header: "Name",
      size: 300,
      // Folders first either way round: the column's own comparator, with the direction read off the column.
      sortFn: (left, right): number => {
        const sort = left
          .getAllCells()
          .find((cell) => cell.column.id === "name")
          ?.column.getIsSorted();
        return compareFoldersFirst(left.original, right.original, sort === "desc");
      },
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
  readonly folders: readonly FileEntry[];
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
 * Recipe: a file browser. A folder's name opens it; the breadcrumb above the table walks back up. The name column
 * sorts folders first either way round, through its own `sortFn`.
 */
export function DataTableRecipeFileBrowser(): React.JSX.Element {
  const [path, setPath] = React.useState<readonly string[]>([]);

  const handleOpen = React.useCallback((id: string): void => {
    setPath((current) => [...current, id]);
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
      <FileCrumbs folders={foldersOnPath(FILE_TREE, path)} onClimb={handleClimb} />
      <DataTable
        data={entriesAt(FILE_TREE, path)}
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
