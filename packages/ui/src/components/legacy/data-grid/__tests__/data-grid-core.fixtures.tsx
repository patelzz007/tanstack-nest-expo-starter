import {
  DataGrid,
  DataGridContainer,
  dataGridFeatures,
  useDataGrid,
  type DataGridScope,
  type DataGridFeatures,
  type DataGridProps,
  type DataGridTableInstance,
} from "@repo/ui/components/legacy/data-grid/data-grid";
import { DataGridTable } from "@repo/ui/components/legacy/data-grid/data-grid-table";
import { useTable, type ColumnDef, type TableOptions } from "@tanstack/react-table";
import { act, render, type RenderResult } from "@testing-library/react";
import { useState, type ReactNode } from "react";

export interface Person {
  id: string;
  name: string;
  team: string;
  age: number;
}

export const PEOPLE: Person[] = [
  { id: "1", name: "Cara", team: "ops", age: 41 },
  { id: "2", name: "Abe", team: "dev", age: 25 },
  { id: "3", name: "Bo", team: "dev", age: 33 },
];

export const manyPeople = (length: number): Person[] =>
  Array.from({ length }, (_, index) => ({
    id: String(index),
    name: `person ${index}`,
    team: "t",
    age: index,
  }));

export type Columns = ColumnDef<DataGridFeatures, Person>[];
export type PersonTable = DataGridTableInstance<Person>;

export const COLUMNS: Columns = [
  { accessorKey: "name", header: "Name", cell: (info) => info.row.original.name },
  { accessorKey: "team", header: "Team", cell: (info) => info.row.original.team },
  { accessorKey: "age", header: "Age", cell: (info) => info.row.original.age },
];

export type Options = Partial<TableOptions<DataGridFeatures, Person>>;

export interface GridProps extends Omit<DataGridProps<Person>, "table" | "recordCount" | "children"> {
  data?: Person[];
  columns?: Columns;
  options?: Options;
  recordCount?: number;
  children?: ReactNode;
}

/** What the last render of the grid handed to its parts. */
export interface Probe {
  record: (context: DataGridScope, table: PersonTable) => void;
  read: () => DataGridScope;
  table: () => PersonTable;
}

function createProbe(): Probe {
  let latest: DataGridScope | undefined;
  let latestTable: PersonTable | undefined;
  return {
    record: (context: DataGridScope, table: PersonTable): void => {
      latest = context;
      latestTable = table;
    },
    table: (): PersonTable => {
      if (!latestTable) throw new Error("the grid did not render");
      return latestTable;
    },
    read: (): DataGridScope => {
      if (!latest) throw new Error("the grid did not render");
      return latest;
    },
  };
}

const Spy = ({ probe, table }: { probe: Probe; table: PersonTable }) => {
  probe.record(useDataGrid(), table);
  return null;
};

const Harness = ({
  probe,
  data = PEOPLE,
  columns = COLUMNS,
  options,
  recordCount,
  children,
  ...props
}: GridProps & { probe: Probe }) => {
  const table = useTable<DataGridFeatures, Person>({
    features: dataGridFeatures,
    columns,
    data,
    getRowId: (row: Person) => row.id,
    ...options,
  });
  return (
    <DataGrid {...props} table={table} recordCount={recordCount ?? data.length}>
      <Spy probe={probe} table={table} />
      <DataGridContainer>{children ?? <DataGridTable />}</DataGridContainer>
    </DataGrid>
  );
};

export interface Grid extends RenderResult {
  context: () => DataGridScope;
  table: () => PersonTable;
  update: (next: GridProps) => void;
}

export function renderGrid(props: GridProps = {}): Grid {
  const probe = createProbe();
  const view = render(<Harness probe={probe} {...props} />);
  return {
    ...view,
    context: probe.read,
    table: probe.table,
    update: (next: GridProps) => view.rerender(<Harness probe={probe} {...next} />),
  };
}

export const all = <E extends Element = HTMLElement>(selector: string): E[] => Array.from(document.querySelectorAll<E>(selector));

export function one<E extends Element = HTMLElement>(selector: string): E {
  const found = document.querySelector<E>(selector);
  if (!found) throw new Error(`nothing matches ${selector}`);
  return found;
}

export const bodyRows = (): HTMLTableRowElement[] => all<HTMLTableRowElement>("tbody tr[data-row-id]");
export const headCell = (columnId: string): HTMLElement => one(`thead th[data-col-id="${columnId}"]`);
export const rowCells = (rowId: string): HTMLElement[] => all(`tbody tr[data-row-id="${rowId}"] > td`);

export const nextFrame = (): Promise<void> =>
  act(() => new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve())));

type StableProps = Omit<GridProps, "data" | "columns" | "options" | "recordCount">;

/**
 * A grid whose `useTable` call does not run again when the grid's props change,
 * which is what a consumer compiled by React Compiler looks like to the grid.
 */
export interface StableGrid extends RenderResult {
  context: () => DataGridScope;
  table: () => PersonTable;
  update: (next: StableProps) => void;
}

export function renderStableGrid(options: Options, initial: StableProps = {}): StableGrid {
  const probe = createProbe();
  let setProps: (next: StableProps) => void = () => {};
  const register = (set: (next: StableProps) => void): void => {
    setProps = set;
  };
  const Inner = ({ table }: { table: ReturnType<typeof useTable<DataGridFeatures, Person>> }) => {
    const [props, set] = useState(initial);
    register(set);
    return (
      <DataGrid {...props} table={table} recordCount={PEOPLE.length}>
        <Spy probe={probe} table={table} />
        {props.children}
        <DataGridContainer>
          <DataGridTable />
        </DataGridContainer>
      </DataGrid>
    );
  };
  const Outer = () => {
    const table = useTable<DataGridFeatures, Person>({
      features: dataGridFeatures,
      columns: COLUMNS,
      data: PEOPLE,
      getRowId: (row: Person) => row.id,
      ...options,
    });
    return <Inner table={table} />;
  };
  const view = render(<Outer />);
  return {
    ...view,
    context: probe.read,
    table: probe.table,
    update: (next: StableProps) => act(() => setProps(next)),
  };
}

/**
 * jsdom has no layout. Every element reports `width.value` as its client width,
 * and `resize` runs the observers, as a browser does when a box changes size.
 */
export interface Layout {
  observers: Set<() => void>;
  resize: (next: number) => void;
}

export function stubLayout(initialWidth: number): Layout {
  const callbacks = new Set<() => void>();
  const width = { value: initialWidth };
  class Observer {
    public constructor(private readonly callback: () => void) {}
    public observe(): void {
      callbacks.add(this.callback);
    }
    public disconnect(): void {
      callbacks.delete(this.callback);
    }
  }
  vi.stubGlobal("ResizeObserver", Observer);
  vi.spyOn(Element.prototype, "clientWidth", "get").mockImplementation(() => width.value);
  return {
    observers: callbacks,
    resize: (next: number) =>
      act(() => {
        width.value = next;
        callbacks.forEach((callback) => callback());
      }),
  };
}

interface Finger {
  identifier: number;
  clientX: number;
}

/** A `TouchList`: jsdom cannot construct one. */
const touchList = (fingers: Finger[]) => ({
  length: fingers.length,
  item: (index: number) => fingers.at(index) ?? null,
});

export function touch(
  target: EventTarget,
  type: "touchstart" | "touchmove" | "touchend" | "touchcancel",
  touches: Finger[],
  changed: Finger[] = touches,
  cancelable = true,
): Event {
  const event = new Event(type, { bubbles: true, cancelable });
  Object.defineProperty(event, "touches", { value: touchList(touches) });
  Object.defineProperty(event, "changedTouches", { value: touchList(changed) });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
}
