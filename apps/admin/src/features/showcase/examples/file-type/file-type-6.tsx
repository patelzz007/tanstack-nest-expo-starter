import { itemAt, PLATFORM_DISPLAY_REGION, utcEpochMs } from "@repo/ui-kit-logic";
import { DataTable, sorting, type DataTableColumnDef, type GridColumnMeta, type GridState } from "@repo/ui/components/data-table";
import { FileType, getFileType, getFileTypeCategory, type FileTypeCategory } from "@repo/ui/components/file-type";
import { formatEpochMs } from "@repo/ui/lib/format/date-time";
import type * as React from "react";

interface FileItemBase {
  readonly id: string;
  readonly name: string;
  /** Last modified, in epoch milliseconds. */
  readonly modifiedAtEpochMs: number;
  readonly owner: string;
}

/** A folder counts its items and has no byte size (so the size column sorts it last). */
interface FolderItem extends FileItemBase {
  readonly kind: "folder";
  readonly items: number;
  readonly size?: undefined;
}

/** A file has its size in bytes. */
interface DocumentItem extends FileItemBase {
  readonly kind: "file";
  readonly size: number;
}

export type FileItem = FolderItem | DocumentItem;

const files: FileItem[] = [
  {
    id: "1",
    name: "Brand assets",
    kind: "folder",
    items: 24,
    modifiedAtEpochMs: utcEpochMs(2026, 10, 2),
    owner: "Ava Patel",
  },
  {
    id: "2",
    name: "Legal",
    kind: "folder",
    items: 6,
    modifiedAtEpochMs: utcEpochMs(2026, 9, 21),
    owner: "Marco Silva",
  },
  {
    id: "3",
    name: "Q3 financial report.pdf",
    kind: "file",
    size: 2516582,
    modifiedAtEpochMs: utcEpochMs(2026, 10, 5),
    owner: "Marco Silva",
  },
  {
    id: "4",
    name: "Customer interviews - synthesis and next steps.docx",
    kind: "file",
    size: 190464,
    modifiedAtEpochMs: utcEpochMs(2026, 10, 6),
    owner: "You",
  },
  {
    id: "5",
    name: "Revenue forecast 2027.xlsx",
    kind: "file",
    size: 933888,
    modifiedAtEpochMs: utcEpochMs(2026, 10, 1),
    owner: "Lena Fischer",
  },
  {
    id: "6",
    name: "Waitlist export.csv",
    kind: "file",
    size: 5033165,
    modifiedAtEpochMs: utcEpochMs(2026, 9, 29),
    owner: "You",
  },
  {
    id: "7",
    name: "Launch keynote.pptx",
    kind: "file",
    size: 19503513,
    modifiedAtEpochMs: utcEpochMs(2026, 10, 4),
    owner: "Ava Patel",
  },
  {
    id: "8",
    name: "Homepage hero.png",
    kind: "file",
    size: 1363149,
    modifiedAtEpochMs: utcEpochMs(2026, 9, 30),
    owner: "Ava Patel",
  },
  {
    id: "9",
    name: "Team offsite.jpg",
    kind: "file",
    size: 3250586,
    modifiedAtEpochMs: utcEpochMs(2026, 9, 12),
    owner: "Lena Fischer",
  },
  {
    id: "10",
    name: "Product walkthrough.mp4",
    kind: "file",
    size: 149631795,
    modifiedAtEpochMs: utcEpochMs(2026, 10, 3),
    owner: "Noah Kim",
  },
  {
    id: "11",
    name: "Podcast episode 12.mp3",
    kind: "file",
    size: 40055603,
    modifiedAtEpochMs: utcEpochMs(2026, 9, 24),
    owner: "Noah Kim",
  },
  {
    id: "12",
    name: "Press kit.zip",
    kind: "file",
    size: 59139686,
    modifiedAtEpochMs: utcEpochMs(2026, 10, 2),
    owner: "Ava Patel",
  },
  {
    id: "13",
    name: "Design system.fig",
    kind: "file",
    size: 24012390,
    modifiedAtEpochMs: utcEpochMs(2026, 10, 6),
    owner: "Ava Patel",
  },
  {
    id: "14",
    name: "app.config.json",
    kind: "file",
    size: 4301,
    modifiedAtEpochMs: utcEpochMs(2026, 10, 6),
    owner: "Noah Kim",
  },
  {
    id: "15",
    name: "Office floor plan.dwg",
    kind: "file",
    size: 7864320,
    modifiedAtEpochMs: utcEpochMs(2026, 8, 27),
    owner: "Lena Fischer",
  },
];

const FAMILY_LABELS: Readonly<Record<Exclude<FileTypeCategory, "file">, string>> = {
  archive: "Archive",
  audio: "Audio",
  code: "Code",
  design: "Design",
  document: "Document",
  empty: "File",
  executable: "Application",
  folder: "Folder",
  font: "Font",
  image: "Image",
  presentation: "Presentation",
  spreadsheet: "Spreadsheet",
  video: "Video",
};

/**
 * The file type a row shows. A folder name is not a file name: "v2.1 exports" would resolve to a "1 exports"
 * extension, so folders never go through getFileType.
 */
function fileTypeOf(file: FileItem): string {
  return file.kind === "folder" ? "folder" : getFileType(file.name);
}

/** The Type column: the file family, or the extension when it has none. */
function kindOf(file: FileItem): string {
  const type = fileTypeOf(file);
  const category = getFileTypeCategory(type);
  // An unknown extension has no family to name, so it names the kind itself.
  return category === "file" ? `${type.toUpperCase()} file` : FAMILY_LABELS[category];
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

// A fixed locale keeps the order identical on the server and the client, and
// numeric puts "episode 2" before "episode 12".
const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/** Sort results: the first row before, after, or level with the second. */
const BEFORE = -1;
const AFTER = 1;

/**
 * The Name order. Folders group ahead of files, as in a file manager; a descending sort reverses the whole order, so
 * they then move to the end.
 */
export function compareByName(a: FileItem, b: FileItem): number {
  if (a.kind !== b.kind) {
    return a.kind === "folder" ? BEFORE : AFTER;
  }
  return collator.compare(a.name, b.name);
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

/** A file's size, or how many items a folder holds. */
function SizeCell({ file }: { readonly file: FileItem }): React.JSX.Element {
  return file.kind === "folder" ? (
    <span className="text-muted-foreground">{String(file.items)} items</span>
  ) : (
    <>{formatBytes(file.size)}</>
  );
}

/** The row's id. */
function fileId(row: FileItem): string {
  return row.id;
}

/** A file's byte size; a folder has none, so it sorts last either way. */
function byteSize(file: FileItem): number | undefined {
  return file.size;
}

/** Figures sit at the end of their column, under a header that ends there too. */
const END: GridColumnMeta = { align: "end" };

// A module constant: the table rebuilds its columns whenever this array changes.
const COLUMNS: readonly DataTableColumnDef<FileItem>[] = [
  {
    accessorKey: "name",
    header: "Name",
    cell: ({ row }): React.JSX.Element => <NameCell file={row.original} />,
    // The whole rows, not their names, so folders can group ahead of files.
    sortFn: (a, b): number => compareByName(a.original, b.original),
    size: 300,
    enableHiding: false,
  },
  { id: "type", accessorFn: kindOf, header: "Type", size: 130 },
  {
    id: "size",
    accessorFn: byteSize,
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
/** Sorted by name to start with. */
const BY_NAME: Partial<GridState> = { sorting: [{ id: "name", desc: false }] };

/** A file browser: every file shows, with no pager, folders first. */
export function FileType6Example(): React.JSX.Element {
  return (
    <DataTable data={files} columns={COLUMNS} getRowId={fileId} features={FEATURES} initialState={BY_NAME} aria-label="Files" />
  );
}
