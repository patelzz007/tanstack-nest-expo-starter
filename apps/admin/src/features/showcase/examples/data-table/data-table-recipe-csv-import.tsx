import { ImportCustomerRowSchema } from "@repo/contracts/showcase";
import {
  type CommitBatch,
  type CommitOutcome,
  type ImportCommitter,
  type ImportField,
  importKey,
  itemAt,
  parseCsv,
  textImportParser,
  type GridCommandResult,
  type ValidRecord,
} from "@repo/ui-kit-logic";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  DataTable,
  DataTableChoice,
  importing,
  rowStatus,
  type DataTableChoiceOption,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridRowStatus,
} from "@repo/ui/components/data-table";
import { Label } from "@repo/ui/components/label";
import { Textarea } from "@repo/ui/components/textarea";
import * as React from "react";
import { z } from "zod";

import {
  type ShowcaseRowWrite,
  useShowcaseDatasetSource,
  useShowcaseDatasetValues,
} from "@/features/showcase/application/showcase-dataset-source";

import { useRowChanges } from "./data-table-extra-shared";
import { DataTableFrame } from "./data-table-frame";

// ── Parsing ────────────────────────────────────────────────────────────────

/**
 * The CSV text as lines of fields, through the kit's CSV engine (`parseCsv` in `@repo/ui-kit-logic`): quoted fields,
 * doubled quotes, CRLF or LF, and the delimiter detected. Lines with nothing in them are left out.
 */
export function csvLines(text: string): readonly (readonly string[])[] {
  return parseCsv(text)
    .rows.map((row) => row.fields)
    .filter((fields) => fields.some((field) => field.trim() !== ""));
}
// ── Mapping ────────────────────────────────────────────────────────────────

const targetSchema = z.enum(["name", "email", "plan", "ignore"]);
export type ImportTarget = z.output<typeof targetSchema>;

const TARGET_LABELS: Readonly<Record<ImportTarget, string>> = {
  name: "Name",
  email: "Email",
  plan: "Plan",
  ignore: "Skip column",
};

/** Guesses a target from a CSV heading, so the common names map themselves. */
export function guessTarget(heading: string): ImportTarget {
  const guessed = targetSchema.safeParse(heading.trim().toLowerCase());
  return guessed.success ? guessed.data : "ignore";
}

/** One CSV line after mapping: its raw cells, and the problem that stops it importing, if any. */
export interface ImportRow {
  readonly id: string;
  readonly line: number;
  readonly cells: readonly string[];
  readonly problem: string | null;
}

const customerSchema = z.object({
  name: z.string().trim().min(1, "Name is missing"),
  email: z.email("Email is not valid"),
  plan: z.enum(["starter", "team", "business"], "Plan must be starter, team or business"),
});

/** A customer, as the rules above accept one. */
export type Customer = z.output<typeof customerSchema>;

/** The first line of a CSV is its headings; the rest are checked against the mapping. */
const FIRST_DATA_LINE = 2;

/** Checks each line against the mapping and the customer rules, keeping the first problem it finds. */
export function reviewRows(lines: readonly (readonly string[])[], mapping: readonly ImportTarget[]): ImportRow[] {
  return lines.map((cells, index): ImportRow => {
    const record: Record<string, string> = {};
    mapping.forEach((target, column) => {
      if (target !== "ignore") {
        record[target] = (cells.at(column) ?? "").trim();
      }
    });
    const checked = customerSchema.safeParse(record);
    const [issue] = checked.success ? [] : checked.error.issues;
    return {
      id: `line-${String(index)}`,
      line: index + FIRST_DATA_LINE,
      cells,
      problem: issue === undefined ? null : issue.message,
    };
  });
}

/** The customers the lines that will import make, in their order. */
export function readyCustomers(lines: readonly (readonly string[])[], mapping: readonly ImportTarget[]): Customer[] {
  return lines.flatMap((cells): Customer[] => {
    const record = new Map<string, string>();
    mapping.forEach((target, column) => {
      if (target !== "ignore") record.set(target, (cells.at(column) ?? "").trim());
    });
    const checked = customerSchema.safeParse(Object.fromEntries(record));
    return checked.success ? [checked.data] : [];
  });
}

/** Each of `added` whose email is not among `emails` yet, each email once, so importing a line twice adds it once. */
export function newCustomers(emails: ReadonlySet<string>, added: readonly Customer[]): readonly Customer[] {
  const seen = new Set(emails);
  return added.filter((customer): boolean => {
    if (seen.has(customer.email)) return false;
    seen.add(customer.email);
    return true;
  });
}

/** The API's customers, which only this recipe adds to. */
export const CUSTOMERS_DATASET = "import-customers";

/** The rows that add `customers` on the API, each under an id the API makes. */
export function customerWrites(customers: readonly Customer[]): readonly ShowcaseRowWrite[] {
  return customers.map(({ name, email, plan }): ShowcaseRowWrite => ({
    kind: "add",
    datasetId: CUSTOMERS_DATASET,
    values: { name, email, plan },
    draftId: email,
  }));
}

/** A line that will import is marked saved ("Will import"); one that will be skipped is struck through ("Skipped"). */
export function importRowStatus(problem: string | null): GridRowStatus {
  return problem === null ? "saved" : "deleted";
}

/** The marks' words, for a screen reader and the tooltip. */
const IMPORT_STATUS_WORDS: Partial<Record<GridRowStatus, string>> = { saved: "Will import", deleted: "Skipped" };

/** A line's mark, read off its result column: the problem, or empty text for a line that will import. */
const FEATURES = [
  rowStatus({
    statusOf: (row) => {
      const problem = row.getValue<string>("result");
      return importRowStatus(problem === "" ? null : problem);
    },
    labels: { column: "Import", status: IMPORT_STATUS_WORDS },
  }),
];
export const SAMPLE_CSV = [
  "Name,Email,Plan,Notes",
  "Aisha Rahman,aisha@example.com,team,Renewal in March",
  '"Ortega, Ben",ben@example.com,business,"Asked for ""priority"" support"',
  "Chen Wei,chen-at-example.com,starter,",
  ",divya@example.com,team,No name given",
  "Elena Petrova,elena@example.com,enterprise,",
].join("\n");

// ── Customers ──────────────────────────────────────────────────────────────

/** What a column of an imported file can fill: each customer field, with the headings a file may give it. */
const CUSTOMER_FIELDS: readonly ImportField[] = [
  { id: "name", label: "Name", type: "text", required: true, aliases: ["customer", "full name"] },
  { id: "email", label: "Email", type: "text", required: true, aliases: ["e-mail", "mail"] },
  { id: "plan", label: "Plan", type: "text", required: true },
];

/** A customer as the API keeps it, under its own id. */
type StoredCustomer = z.output<typeof ImportCustomerRowSchema>;

const CUSTOMER_COLUMNS: readonly DataTableColumnDef<StoredCustomer>[] = [
  { accessorKey: "name", header: "Name", size: 200 },
  { accessorKey: "email", header: "Email", size: 240 },
  { accessorKey: "plan", header: "Plan", size: 120 },
];

/** A customer's id, which the API made. */
function getCustomerId(customer: StoredCustomer): string {
  return customer.id;
}

/**
 * The emails the API holds as the recipe last read them, and the write that adds customers. The recipe keeps the
 * emails here after each render; the import, built once, reads them and adds through it when it runs.
 */
export class CustomerBook {
  #emails: ReadonlySet<string>;
  readonly #add: (added: readonly Customer[]) => Promise<GridCommandResult>;

  public constructor(add: (added: readonly Customer[]) => Promise<GridCommandResult>) {
    this.#emails = new Set();
    this.#add = add;
  }

  /** Keeps the emails of the render that just committed. */
  public keep(emails: readonly string[]): void {
    this.#emails = new Set(emails);
  }

  /** The emails the customers have now. */
  public emails(): ReadonlySet<string> {
    return this.#emails;
  }

  /** Adds those of `added` whose email is new, each once, on the API. */
  public add(added: readonly Customer[]): Promise<GridCommandResult> {
    return this.#add(newCustomers(this.#emails, added));
  }
}

/** How a save of a batch ended, as the import dialog reads it. */
export function commitOutcomeOf(result: GridCommandResult): CommitOutcome {
  switch (result.kind) {
    case "applied":
      return { kind: "committed", rejected: [] };
    case "rejected":
      return { kind: "failed", message: result.reason, retryable: true };
    case "conflict":
      return { kind: "failed", message: "The customers changed meanwhile", retryable: true };
  }
}

/** Saves an imported batch on the API, all of it in one command; a refusal fails the batch, to be tried again. */
function bookCommitter(book: CustomerBook): ImportCommitter<Customer> {
  return {
    supportsAtomic: true,
    commit: async (batch: CommitBatch<Customer>): Promise<CommitOutcome> => {
      return commitOutcomeOf(await book.add(batch.records.map((valid: ValidRecord<Customer>): Customer => valid.record)));
    },
  };
}

/**
 * The kit's Import dialog over the customers: pick a CSV file, map its columns (suggested from the headings), check
 * every row against the customer rules, then save the valid ones, a repeated or existing email refused. CSV is read on
 * the page, as a customer list is small; the kit reads XLSX and JSON in a Web Worker.
 */
function customerFeatures(book: CustomerBook): readonly DataTableFeature[] {
  return [
    importing<Customer>({
      schema: customerSchema,
      fields: CUSTOMER_FIELDS,
      keyFields: ["email"],
      existingKeys: () => new Set([...book.emails()].map((email) => importKey([email]))),
      onImport: bookCommitter(book),
      mode: "partial",
      formats: ["text"],
      parsers: [textImportParser()],
    }),
  ];
}

// ── Component ──────────────────────────────────────────────────────────────

/** The field each column fills. Read from context, so a new mapping does not rebuild the column headers. */
const MappingContext = React.createContext<readonly ImportTarget[]>([]);

interface MappingSelectProps {
  readonly column: number;
  readonly heading: string;
  readonly onChange: (column: number, target: ImportTarget) => void;
}

/** A field a column can fill, as a choice. */
interface TargetOption extends DataTableChoiceOption {
  readonly target: ImportTarget;
}

/** The fields a column can fill, as choices. */
const TARGET_OPTIONS: readonly TargetOption[] = targetSchema.options.map((target: ImportTarget): TargetOption => ({
  value: target,
  label: TARGET_LABELS[target],
  target,
}));

/** The choice in a column's header that says which field the column fills. */
function MappingSelect({ column, heading, onChange }: MappingSelectProps): React.JSX.Element {
  const target = itemAt(React.use(MappingContext), column, "ignore");
  const handlePick = React.useCallback(
    (option: TargetOption): void => {
      onChange(column, option.target);
    },
    [column, onChange],
  );
  return (
    <div className="grid gap-1 py-1">
      <span className="text-xs text-muted-foreground">{heading}</span>
      <DataTableChoice<TargetOption>
        value={target}
        options={TARGET_OPTIONS}
        onPick={handlePick}
        aria-label={`Field for column ${heading}`}
      />
    </div>
  );
}

/** A row's stable id. */
function getImportRowId(row: ImportRow): string {
  return row.id;
}

/** The line number, one column per CSV heading with its field select, then what happens to the line. */
function importColumns(
  headings: readonly string[],
  onChange: MappingSelectProps["onChange"],
): readonly DataTableColumnDef<ImportRow>[] {
  return [
    {
      accessorKey: "line",
      header: "Line",
      size: 70,
      meta: { align: "end" },
      cell: ({ row }): React.JSX.Element => <span className="text-muted-foreground tabular-nums">{row.original.line}</span>,
    },
    ...headings.map((heading, column): DataTableColumnDef<ImportRow> => ({
      id: `column-${String(column)}`,
      size: 170,
      meta: { label: heading },
      header: (): React.JSX.Element => <MappingSelect column={column} heading={heading} onChange={onChange} />,
      accessorFn: (row: ImportRow): string => row.cells.at(column) ?? "",
    })),
    {
      id: "result",
      header: "Result",
      size: 240,
      // The problem, or empty text for a line that will import: the row mark reads it.
      accessorFn: (row: ImportRow): string => row.problem ?? "",
      cell: ({ row }): React.JSX.Element =>
        row.original.problem === null ? (
          <Badge variant="success-light">Ready</Badge>
        ) : (
          <Badge variant="destructive-light">{row.original.problem}</Badge>
        ),
    },
  ];
}

/**
 * Recipe: importing a CSV. Paste text, then map each column to a field with the select in its header (common
 * headings map themselves). Every line is checked: lines that will import are marked, lines that will be skipped
 * are struck through with the reason, and Import adds the others to the customers on the API (each email once; the
 * lines pasted are checked in the browser, as they are not stored until then). Parsing is the kit's CSV engine;
 * checking lives in the recipe; the table only shows the result. The customers table below imports a file through the
 * kit's own dialog instead.
 */
export function DataTableRecipeCsvImport(): React.JSX.Element {
  const textId = React.useId();
  const [text, setText] = React.useState(SAMPLE_CSV);
  // Split once per text, so `headings` and `lines` keep their identity between renders and the memos below hold.
  const { headings, lines } = React.useMemo((): {
    readonly headings: readonly string[];
    readonly lines: readonly (readonly string[])[];
  } => {
    const [first = [], ...rest] = csvLines(text);
    return { headings: first, lines: rest };
  }, [text]);
  const [mappingOverrides, setMappingOverrides] = React.useState<ReadonlyMap<number, ImportTarget>>(new Map());
  const mapping = React.useMemo(
    (): ImportTarget[] => headings.map((heading, column) => mappingOverrides.get(column) ?? guessTarget(heading)),
    [headings, mappingOverrides],
  );
  const rows = React.useMemo((): ImportRow[] => reviewRows(lines, mapping), [lines, mapping]);
  const readyCount = rows.filter((row) => row.problem === null).length;
  const customers = useShowcaseDatasetSource(CUSTOMERS_DATASET, ImportCustomerRowSchema);
  const emails = useShowcaseDatasetValues(CUSTOMERS_DATASET, "email");
  const changes = useRowChanges();
  const book = React.useMemo(
    (): CustomerBook =>
      new CustomerBook((added: readonly Customer[]): Promise<GridCommandResult> =>
        changes.execute({ type: "showcase.change-rows", commandId: crypto.randomUUID(), changes: customerWrites(added) }, {}),
      ),
    [changes],
  );
  React.useLayoutEffect((): void => {
    book.keep(emails);
  });
  // The table reads its features on its first render. They read the emails when an import runs.
  const features = React.useMemo((): readonly DataTableFeature[] => customerFeatures(book), [book]);

  const handleTextChange = React.useCallback((event: React.ChangeEvent<HTMLTextAreaElement>): void => {
    setText(event.currentTarget.value);
    setMappingOverrides(new Map());
  }, []);

  const handleImport = React.useCallback((): void => {
    void book.add(readyCustomers(lines, mapping));
  }, [book, lines, mapping]);

  const handleMappingChange = React.useCallback((column: number, target: ImportTarget): void => {
    setMappingOverrides((current) => new Map(current).set(column, target));
  }, []);

  const columns = React.useMemo(
    (): readonly DataTableColumnDef<ImportRow>[] => importColumns(headings, handleMappingChange),
    [headings, handleMappingChange],
  );

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor={textId}>CSV</Label>
        <Textarea id={textId} value={text} onChange={handleTextChange} rows={6} className="font-mono text-xs" />
      </div>
      <DataTableFrame
        title="Review import"
        description={`${String(readyCount)} of ${String(rows.length)} lines will import.`}
        actions={
          <Button size="sm" disabled={readyCount === 0} onClick={handleImport}>
            Import {readyCount}
          </Button>
        }
      >
        <MappingContext value={mapping}>
          <DataTable data={rows} columns={columns} getRowId={getImportRowId} aria-label="Lines to import" features={FEATURES} />
        </MappingContext>
      </DataTableFrame>
      <DataTableFrame
        title="Customers"
        description={`${String(emails.length)} customers. Add the lines above, or import a CSV file.`}
      >
        <DataTable
          source={customers}
          columns={CUSTOMER_COLUMNS}
          getRowId={getCustomerId}
          aria-label="Customers"
          features={features}
        />
      </DataTableFrame>
    </div>
  );
}
