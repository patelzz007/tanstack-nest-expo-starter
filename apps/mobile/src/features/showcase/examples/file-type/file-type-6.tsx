import { getFileType, getFileTypeCategory, type FileTypeCategory } from "@repo/ui-kit-logic";
import { DataGrid, DataGridContainer, DataGridTable } from "@repo/ui-native/components/data-grid";
import { DataGridColumnHeader } from "@repo/ui-native/components/data-grid-parts";
import { FileType } from "@repo/ui-native/components/file-type";
import { dataGridFeatures, type DataGridFeatures } from "@repo/ui-native/lib/data-grid";
import { useDataGridSource } from "@repo/ui-native/lib/data-grid-source";
import { useTable, type CellContext, type ColumnDef, type SortingState } from "@tanstack/react-table";
import * as React from "react";
import { Text, View } from "react-native";
import { z } from "zod";

import { useShowcaseDatasetSource } from "../../application/showcase-datasets";
import { formatFileSize } from "./file-type-sample";

/**
 * A file or a folder as the API sends one (`mobile-files`): a file has its size in bytes; a folder counts its items
 * and has no byte size (so it sorts last by size).
 */
const FILE_ROWS = z.discriminatedUnion("kind", [
  z.object({ id: z.string(), name: z.string(), owner: z.string(), kind: z.literal("file"), size: z.number() }),
  z.object({ id: z.string(), name: z.string(), owner: z.string(), kind: z.literal("folder"), items: z.number() }),
]);
type FileItem = z.output<typeof FILE_ROWS>;

/** Every file on one page. */
const FIRST_PAGE = { pageIndex: 0, pageSize: 100 };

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

function typeOf(file: FileItem): string {
  return file.kind === "folder" ? "folder" : getFileType(file.name);
}

/** The Type column: the family's name, or an unknown extension spelled out. */
function kindOf(file: FileItem): string {
  const type = typeOf(file);
  const category = getFileTypeCategory(type);
  return category === "file" ? `${type.toUpperCase()} file` : FAMILY_LABELS[category];
}

/**
 * The sort the server is sent: by name means folders ahead of files (`kind` descending: "folder" after "file"), then
 * by name, either way round; any other column as it is.
 */
export function serverSortOf(sorting: SortingState): SortingState {
  return sorting.flatMap((sort) => (sort.id === "name" ? [{ id: "kind", desc: !sort.desc }, sort] : [sort]));
}

/** A file's id. */
function fileId(file: FileItem): string {
  return file.id;
}

function NameCell({ row }: CellContext<DataGridFeatures, FileItem>): React.JSX.Element {
  return (
    <View className="flex-row items-center gap-2.5">
      <FileType type={typeOf(row.original)} size="sm" />
      <Text numberOfLines={1} className="text-label font-sans-medium flex-1 text-foreground">
        {row.original.name}
      </Text>
    </View>
  );
}

function SizeCell({ row }: CellContext<DataGridFeatures, FileItem>): React.JSX.Element {
  const file = row.original;
  return (
    <Text className="text-label font-sans text-muted-foreground tabular-nums">
      {file.kind === "folder" ? `${String(file.items)} items` : formatFileSize(file.size)}
    </Text>
  );
}

const WIDTH = { name: 240, type: 120, size: 100, owner: 130 } satisfies Record<string, number>;

const COLUMNS: ColumnDef<DataGridFeatures, FileItem>[] = [
  {
    accessorKey: "name",
    header: ({ column }) => <DataGridColumnHeader column={column} />,
    cell: NameCell,
    size: WIDTH.name,
    meta: { headerTitle: "Name" },
  },
  {
    id: "type",
    accessorFn: kindOf,
    header: ({ column }) => <DataGridColumnHeader column={column} />,
    // Read from the name's extension on the phone, so not a field the server sorts by.
    enableSorting: false,
    size: WIDTH.type,
    meta: { headerTitle: "Type" },
  },
  // Folders have no byte size, so they sit last in both directions.
  {
    accessorKey: "size",
    header: ({ column }) => <DataGridColumnHeader column={column} />,
    cell: SizeCell,
    size: WIDTH.size,
    meta: { headerTitle: "Size", align: "end" },
  },
  {
    accessorKey: "owner",
    header: ({ column }) => <DataGridColumnHeader column={column} />,
    size: WIDTH.owner,
    meta: { headerTitle: "Owner" },
  },
];

const INITIAL_SORTING: SortingState = [{ id: "name", desc: false }];

// A file browser over the API's files: folders sorted ahead of files, a Type column read from each file's family, item counts in place of sizes for folders.
export function FileType6Example(): React.JSX.Element {
  const [sorting, setSorting] = React.useState<SortingState>(INITIAL_SORTING);
  const source = useShowcaseDatasetSource("mobile-files", FILE_ROWS);
  const page = useDataGridSource(source, { sorting: serverSortOf(sorting), pagination: FIRST_PAGE });
  // No pager: every file shows on one page the server sorted.
  const table = useTable({
    features: dataGridFeatures,
    manualSorting: true,
    manualFiltering: true,
    manualPagination: true,
    columns: COLUMNS,
    data: page.rows,
    getRowId: fileId,
    state: { sorting },
    onSortingChange: setSorting,
  });
  return (
    <DataGrid table={table} recordCount={page.total ?? page.rows.length} isLoading={page.status === "loading"}>
      <DataGridContainer>
        <DataGridTable />
      </DataGridContainer>
    </DataGrid>
  );
}
