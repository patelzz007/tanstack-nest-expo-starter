import {
  DataGrid,
  DataGridContainer,
  dataGridFeatures,
  type DataGridColumnCellEdit,
  type DataGridFeatures,
  type DataGridProps,
  type DataGridTableInstance,
} from '@repo/ui/components/data-grid/data-grid';
import { DataGridCellSelection } from '@repo/ui/components/data-grid/data-grid-cell-selection';
import { DataGridScrollArea } from '@repo/ui/components/data-grid/data-grid-scroll-area';
import { DataGridTable } from '@repo/ui/components/data-grid/data-grid-table';
import type { DataValue } from '@repo/ui/lib/types';
import { useTable, type ColumnDef } from '@tanstack/react-table';
import { act, render } from '@testing-library/react';
import { type ComponentProps, type ReactNode } from 'react';
import { z } from 'zod';

export interface Person {
  id: string;
  name: string;
  team: string;
  age: number | null;
  note: string;
}

export const PEOPLE: Person[] = [
  { id: '1', name: 'Cara', team: 'ops', age: 41, note: 'a' },
  { id: '2', name: 'Abe', team: 'dev', age: 25, note: 'b' },
  { id: '3', name: 'Bo', team: 'dev', age: null, note: 'c' },
  { id: '4', name: 'Di', team: 'ops', age: 50, note: 'd' },
];

export type Columns = ColumnDef<DataGridFeatures, Person>[];

const AgeSchema = z.coerce.number().int();

export const ageEdit: DataGridColumnCellEdit<object> = {
  parse: (raw: string): DataValue => {
    const parsed = AgeSchema.safeParse(raw);
    return parsed.success ? parsed.data : undefined;
  },
  format: (value: DataValue): string => `${String(value ?? '')}y`,
  clearValue: 0,
  control: 'text',
};

/** name (text editor), team (textarea), age (parsed), note (read only). */
export const COLUMNS: Columns = [
  { accessorKey: 'name', header: 'Name', meta: { cellEdit: { control: 'text' } } },
  { accessorKey: 'team', header: 'Team', meta: { cellEdit: { control: 'textarea' } } },
  { accessorKey: 'age', header: 'Age', meta: { cellEdit: ageEdit, headerTitle: 'Years' } },
  { accessorKey: 'note', header: 'Note' },
];

export interface SheetOptions extends Omit<
  DataGridProps<DataGridFeatures, Person>,
  'table' | 'recordCount' | 'children'
> {
  data?: Person[];
  columns?: Columns;
  pageSize?: number;
  controller?: ComponentProps<typeof DataGridCellSelection>;
  extra?: ReactNode;
  pinned?: { top?: string[]; bottom?: string[] };
  hidden?: string[];
  pinnedColumns?: { start?: string[]; end?: string[] };
}

export interface Sheet {
  table: () => DataGridTableInstance<Person>;
  root: HTMLElement;
  viewport: () => HTMLElement;
  grid: () => HTMLTableElement;
  cell: (rowId: string, columnId: string) => HTMLTableCellElement;
  unmount: () => void;
  rerender: (next: SheetOptions) => void;
}

export function query<T extends Element>(
  parent: ParentNode,
  selector: string,
  type: new () => T,
): T {
  const node = parent.querySelector(selector);
  if (node instanceof type) return node;
  throw new Error(`no ${selector}`);
}

export function renderSheet(options: SheetOptions = {}): Sheet {
  let current: DataGridTableInstance<Person> | null = null;

  const Harness = ({
    data = PEOPLE,
    columns = COLUMNS,
    pageSize = 10,
    controller,
    extra,
    pinned,
    hidden = [],
    pinnedColumns,
    tableLayout,
    ...props
  }: SheetOptions): ReactNode => {
    const table = useTable({
      features: dataGridFeatures,
      columns,
      data,
      getRowId: (row: Person) => row.id,
      initialState: {
        pagination: { pageIndex: 0, pageSize },
        rowPinning: { top: pinned?.top ?? [], bottom: pinned?.bottom ?? [] },
        columnVisibility: Object.fromEntries(hidden.map((id) => [id, false])),
        columnPinning: { start: pinnedColumns?.start ?? [], end: pinnedColumns?.end ?? [] },
      },
    });
    current = table;
    return (
      <DataGrid
        {...props}
        table={table}
        recordCount={data.length}
        tableLayout={{ cellSelection: true, rowsPinnable: pinned !== undefined, ...tableLayout }}
      >
        <DataGridContainer>
          <DataGridScrollArea>
            <DataGridTable />
          </DataGridScrollArea>
          <DataGridCellSelection {...controller} />
          {extra}
        </DataGridContainer>
      </DataGrid>
    );
  };

  const view = render(<Harness {...options} />);
  const viewport = (): HTMLElement =>
    query(view.container, '[data-slot="data-grid-table-viewport"]', HTMLElement);

  return {
    table: () => {
      if (!current) throw new Error('no table');
      return current;
    },
    root: view.container,
    viewport,
    grid: () => query(view.container, 'table', HTMLTableElement),
    cell: (rowId, columnId) =>
      query(
        view.container,
        `tr[data-row-id="${rowId}"] td[data-col-id="${columnId}"]`,
        HTMLTableCellElement,
      ),
    unmount: view.unmount,
    rerender: (next) => view.rerender(<Harness {...next} />),
  };
}

/** Lets animation frames and zero-delay timers run. */
export async function settle(ms = 40): Promise<void> {
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));
}

export function focusCell(sheet: Sheet, rowId: string, columnId: string): void {
  act(() => sheet.table().setFocusedCell(rowId, columnId));
}

export function selectRange(sheet: Sheet, from: [string, string], to: [string, string]): void {
  const [anchorRowId, anchorColumnId] = from;
  const [focusRowId, focusColumnId] = to;
  act(() =>
    sheet.table().selectCellRange(
      {
        anchorRowId,
        anchorColumnId,
        focusRowId,
        focusColumnId,
      },
      { mode: 'replace' },
    ),
  );
}

export function focusedId(sheet: Sheet): string {
  const cell = sheet.table().getFocusedCell();
  return cell ? `${cell.row.id}:${cell.column.id}` : 'none';
}

export function boundsText(sheet: Sheet): string {
  return sheet
    .table()
    .getCellSelectionBounds()
    .map((b) => `${b.minRowIndex}-${b.maxRowIndex}/${b.minColumnIndex}-${b.maxColumnIndex}`)
    .join(' ');
}
