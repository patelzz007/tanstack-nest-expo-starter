// Advanced scenario 23, Prospect Database (#51, PRESETS.md): made-up prospects in one windowed list, 10,000 to start
// and the dataset's full 50,000 a pick away, with intent cards over them, search, sorting, a side sheet per prospect,
// and a hand-over of the ticked prospects to another rep. The filter builder takes rules such as "intent at least 70,
// in Selangor" over any column, each shown as a removable chip; the five saved lists (PROSPECT_LISTS) are one-press
// presets; and Views keeps the person's own arrangements of the list by name, in this browser. The API holds the
// prospects (`/showcase-datasets/prospect-database`, and its 10,000 variant): it sorts, filters and searches them,
// sends them a cursor page at a time as the reader scrolls, and keeps each hand-over. The window mounts only the rows
// in view, so it scrolls smoothly at either size.

import {
  HIGH_INTENT_SCORE,
  PROSPECT_LISTS,
  PROSPECT_REP_NAMES,
  type ProspectRow,
  ProspectRowSchema,
} from "@repo/contracts/showcase";
import type { GridFilterPreset } from "@repo/ui-kit-logic";
import type { BadgeVariant } from "@repo/ui/components/badge";
import {
  analyticsCell,
  columnPinning,
  crmPreset,
  infiniteScroll,
  DataTable,
  DataTableChoice,
  filterBuilder,
  filterChips,
  filtering,
  quickFilters,
  savedViews,
  type BulkAction,
  type DataTableChoiceOption,
  type DataTableColumnDef,
  type DataTableFeature,
  type FilterBuilderColumn,
  type GridBulkActionCommand,
  type GridCommandBase,
  type GridCommandPort,
  type GridCommandResult,
  type GridRecordTarget,
  type GridState,
} from "@repo/ui/components/data-table";
import { cellRenderer, type CellChip } from "@repo/ui/components/data-table-cells/data-table-cells";
import { formatMinorUnits } from "@repo/ui/lib/format/money";
import * as React from "react";

import {
  type ShowcaseRowChangeInput,
  useShowcaseDatasetMeta,
  useShowcaseDatasetSource,
  useShowcaseRowCommands,
} from "@/features/showcase/application/showcase-dataset-source";
import { showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { ScenarioKpiBand } from "./data-table-scenario-kit-16-30";

/** The prospects in one cursor page. */
export const PROSPECT_PAGE_SIZE = 100;

/** The list the page opens on: 10,000 prospects. */
export const PROSPECT_OPENING_SIZE = 10_000;

/** The dataset's full list, a pick away: 50,000 prospects. */
export const PROSPECT_FULL_SIZE = 50_000;

/** The dataset of a list of `size` prospects: the full list, or the API's variant of that size. */
export function prospectDatasetOf(size: number): string {
  return size === PROSPECT_FULL_SIZE ? "prospect-database" : `prospect-database-${String(size)}`;
}

/** A prospect's id. */
function prospectId(row: ProspectRow): string {
  return row.id;
}

/** Each industry's badge tone, so an industry reads the same on every row. */
const INDUSTRY_TONES: ReadonlyMap<string, BadgeVariant> = new Map<string, BadgeVariant>([
  ["Retail", "blue"],
  ["Manufacturing", "orange"],
  ["Logistics", "teal"],
  ["Hospitality", "violet"],
  ["Healthcare", "green"],
  ["Education", "yellow"],
  ["Technology", "red"],
]);

/** An industry's badge tone; an unknown industry is plain. */
export function industryTone(industry: string): BadgeVariant {
  return INDUSTRY_TONES.get(industry) ?? "secondary";
}

/** The stages a prospect moves through, as the stage column writes them. */
const STAGES = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "qualified", label: "Qualified" },
  { value: "nurturing", label: "Nurturing" },
  { value: "handed-over", label: "Handed over" },
];

/**
 * The columns the filter builder offers. The lists column reads a prospect's lists as one text ("Q1 outreach, Dormant"),
 * so a list is found by "contains"; the estimated value is left out, as it is kept in sen and the builder compares the
 * number typed.
 */
export const PROSPECT_FILTER_COLUMNS: Readonly<Record<string, FilterBuilderColumn>> = {
  intentScore: { kind: "number", label: "Intent" },
  state: { kind: "text" },
  industry: { kind: "enum", options: [...INDUSTRY_TONES.keys()].map((industry) => ({ value: industry, label: industry })) },
  stage: { kind: "enum", options: STAGES },
  employees: { kind: "number" },
  owner: { kind: "text" },
  lists: { kind: "text" },
  company: { kind: "text" },
};

/** The saved lists as presets: pressing one shows the prospects on that list, pressing it again shows every one. */
export const PROSPECT_LIST_PRESETS: readonly GridFilterPreset[] = PROSPECT_LISTS.map((list: string): GridFilterPreset => ({
  id: `list:${list}`,
  label: list,
  filter: {
    kind: "group",
    combinator: "and",
    children: [{ kind: "condition", field: "lists", operator: "contains", value: list }],
  },
  search: "",
}));

/** The tone of an intent score: high, warm or cold. */
export function intentTone(row: ProspectRow): "success" | "warning" | "muted" {
  if (row.intentScore >= HIGH_INTENT_SCORE) return "success";
  return row.intentScore >= 40 ? "warning" : "muted";
}

/** The list's columns: the company pinned at the start, then who, how keen, where in the funnel, and whose. */
const COLUMNS: readonly DataTableColumnDef<ProspectRow>[] = [
  { accessorKey: "company", header: "Company", size: 240, meta: { label: "Company" } },
  {
    accessorKey: "contact",
    header: "Contact",
    size: 220,
    cell: analyticsCell(
      cellRenderer<ProspectRow, "avatar">("avatar", { descriptionFor: (row: ProspectRow): string => row.title }),
    ),
    meta: { label: "Contact" },
  },
  {
    accessorKey: "email",
    header: "E-mail",
    size: 240,
    enableSorting: false,
    cell: analyticsCell(
      cellRenderer<ProspectRow, "link">("link", { hrefFor: (row: ProspectRow): string => `mailto:${row.email}` }),
    ),
    meta: { label: "E-mail" },
  },
  {
    accessorKey: "industry",
    header: "Industry",
    size: 140,
    cell: analyticsCell(
      cellRenderer<ProspectRow, "badge">("badge", { variantFor: (row: ProspectRow): BadgeVariant => industryTone(row.industry) }),
    ),
    meta: { label: "Industry" },
  },
  { accessorKey: "state", header: "State", size: 150, meta: { label: "State" } },
  {
    accessorKey: "employees",
    header: "Employees",
    size: 120,
    cell: analyticsCell(cellRenderer<ProspectRow, "number">("number", {})),
    meta: { label: "Employees", align: "end" },
  },
  {
    accessorKey: "intentScore",
    header: "Intent",
    size: 150,
    cell: analyticsCell(cellRenderer<ProspectRow, "progress">("progress", { max: 100, toneFor: intentTone })),
    meta: { label: "Intent", align: "end" },
  },
  {
    accessorKey: "intentTopic",
    header: "Topic",
    size: 140,
    cell: analyticsCell(cellRenderer<ProspectRow, "badge">("badge", { variant: "outline" })),
    meta: { label: "Topic" },
  },
  {
    accessorKey: "stage",
    header: "Stage",
    size: 140,
    cell: analyticsCell(
      cellRenderer<ProspectRow, "status">("status", {
        options: [
          { value: "new", label: "New", tone: "info" },
          { value: "contacted", label: "Contacted", tone: "neutral" },
          { value: "qualified", label: "Qualified", tone: "success" },
          { value: "nurturing", label: "Nurturing", tone: "warning" },
          { value: "handed-over", label: "Handed over", tone: "muted" },
        ],
      }),
    ),
    meta: { label: "Stage" },
  },
  {
    accessorKey: "owner",
    header: "Owner",
    size: 190,
    cell: analyticsCell(cellRenderer<ProspectRow, "avatar">("avatar", {})),
    meta: { label: "Owner" },
  },
  {
    id: "lists",
    accessorFn: (row: ProspectRow): string => row.lists.join(", "),
    header: "Lists",
    size: 220,
    enableSorting: false,
    cell: analyticsCell(
      cellRenderer<ProspectRow, "chips">("chips", {
        chips: (row: ProspectRow): readonly CellChip[] => row.lists.map((list: string): CellChip => ({ label: list })),
        maxVisible: 2,
        variant: "outline",
      }),
    ),
    meta: { label: "Lists" },
  },
  {
    accessorKey: "lastActivityAt",
    header: "Last activity",
    size: 140,
    cell: analyticsCell(cellRenderer<ProspectRow, "date">("date", { mode: "relative" })),
    meta: { label: "Last activity" },
  },
  {
    accessorKey: "estimatedValue",
    header: "Est. value",
    size: 140,
    cell: analyticsCell(cellRenderer<ProspectRow, "currency">("currency", { currency: "MYR" })),
    meta: { label: "Est. value", align: "end" },
  },
];

/** Opens warmest first, with the company frozen at the start. */
const INITIAL_STATE: Partial<GridState> = {
  // The API reads the list a cursor page at a time, appended as the reader scrolls: the window draws what is in view.
  pagination: { kind: "cursor", cursor: null, pageSize: PROSPECT_PAGE_SIZE },
  sorting: [{ id: "intentScore", desc: true }],
  columnPinning: { start: ["company"], end: [] },
};

/** The prospects a hand-over moves: the ticked ones. A hand-over of every match is not offered, so it moves none. */
export function pickedProspects(target: GridRecordTarget): ReadonlySet<string> {
  return new Set(target.kind === "rows" ? target.rowIds : []);
}

/** A hand-over as the API is sent it: the ticked prospects of a dataset, and the rep they go to. */
export interface HandOverCommand extends GridCommandBase<"hand-over"> {
  readonly datasetId: string;
  readonly rowIds: readonly string[];
  readonly owner: string;
}

/** What the API is asked to change for a hand-over: each prospect's rep and stage, whatever its version. */
export function handOverChanges(command: HandOverCommand): readonly ShowcaseRowChangeInput[] {
  return command.rowIds.map((rowId: string): ShowcaseRowChangeInput => ({
    datasetId: command.datasetId,
    rowId,
    changes: { owner: command.owner, stage: "handed-over" },
    version: null,
  }));
}

/** One label and value of the side sheet. */
function Fact({ label, children }: { readonly label: string; readonly children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

/** A prospect's details, as the side sheet shows them. */
export function ProspectSheet({ prospect }: { readonly prospect: ProspectRow }): React.JSX.Element {
  return (
    <dl className="grid grid-cols-2 gap-4">
      <Fact label="Contact">
        {prospect.contact}, {prospect.title}
      </Fact>
      <Fact label="E-mail">
        <a className="text-primary underline-offset-4 hover:underline" href={`mailto:${prospect.email}`}>
          {prospect.email}
        </a>
      </Fact>
      <Fact label="Industry">{prospect.industry}</Fact>
      <Fact label="State">{prospect.state}</Fact>
      <Fact label="Intent">
        {prospect.intentScore} / 100, {prospect.intentTopic}
      </Fact>
      <Fact label="Owner">{prospect.owner}</Fact>
      <Fact label="Lists">{prospect.lists.length === 0 ? "None" : prospect.lists.join(", ")}</Fact>
      <Fact label="Estimated value">{formatMinorUnits(prospect.estimatedValue, "MYR", "en-MY")}</Fact>
    </dl>
  );
}

/** What the bar says when no rep is picked yet. */
export const NO_REP_PICKED = "pick the rep to hand them to, above the list, then try again";

/** The hand-over action, on ticked rows only: handing every match of a search to one rep is not offered. */
export const HAND_OVER: BulkAction = {
  id: "hand-over",
  label: "Hand over",
  enabled: (target: GridRecordTarget): boolean => target.kind === "rows",
};

/** The answer to a hand-over to `owner`: refused, with the way out, while no rep is picked. */
export function handOverAnswer(commandId: string, owner: string): GridCommandResult {
  return owner === "" ? { kind: "rejected", commandId, reason: NO_REP_PICKED, issues: [] } : { kind: "applied", commandId };
}

/**
 * The example's write side: the rep the next hand-over goes to, and the handler of the hand-over command, which sends
 * it to the API. The grid reads its features once, so they talk to this one object.
 */
export class ProspectBook implements GridCommandPort<GridBulkActionCommand> {
  private owner = "";

  /** A book of the dataset `datasetId`, whose hand-overs go to `server`. */
  public constructor(
    private readonly datasetId: string,
    private readonly server: GridCommandPort<HandOverCommand>,
  ) {}

  /** Picks the rep the next hand-over goes to; none (`""`) until one is picked. */
  public pick(owner: string): void {
    this.owner = owner;
  }

  /** Sends the ticked prospects to the API for the rep picked, or refuses, saying how to go on, while none is. */
  public async execute(command: GridBulkActionCommand): Promise<GridCommandResult> {
    const answer = handOverAnswer(command.commandId, this.owner);
    if (answer.kind !== "applied") return answer;
    return this.server.execute(
      {
        type: "hand-over",
        commandId: command.commandId,
        datasetId: this.datasetId,
        rowIds: [...pickedProspects(command.target)],
        owner: this.owner,
      },
      {},
    );
  }
}

/** The side sheet of a row's prospect, or nothing for a row that is not one. */
export function prospectSheetOf<TData>(original: TData): React.ReactNode {
  const prospect = ProspectRowSchema.safeParse(original);
  return prospect.success ? <ProspectSheet prospect={prospect.data} /> : null;
}

/**
 * The features of the list: the CRM preset, with the hand-over sent to `book` and a side sheet per prospect; the
 * filter builder, its chips and the saved lists as presets; and the person's saved views.
 */
function featuresOf(book: ProspectBook): readonly DataTableFeature[] {
  // TODO(#51 follow-up): savedViews() starts empty for each person and takes no views to seed it with, so the five
  // saved lists are presets of quickFilters() beside it rather than saved views.
  return [
    ...crmPreset({
      rowSelection: { rowLabel: (row): string => row.getValue<string>("company") },
      bulkActions: { port: book, actions: [HAND_OVER] },
      // The sheet's title and its open buttons' names are the row's first cell, the company.
      sideSheet: { render: (row): React.ReactNode => prospectSheetOf(row.original) },
    }),
    columnPinning(),
    infiniteScroll(),
    filtering(),
    filterBuilder({ columns: PROSPECT_FILTER_COLUMNS }),
    filterChips(),
    quickFilters({ presets: PROSPECT_LIST_PRESETS, labels: { presets: "Saved lists" } }),
    savedViews({ gridId: "showcase-data-table-scenario-23" }),
  ];
}

/** The reps a hand-over can go to, as choices. */
const REP_OPTIONS: readonly DataTableChoiceOption[] = PROSPECT_REP_NAMES.map((rep): DataTableChoiceOption => ({
  value: rep,
  label: rep,
}));

/** A list size, as a choice. */
interface SizeOption extends DataTableChoiceOption {
  readonly size: number;
}

/**
 * The list of `size` prospects under their intent cards; tick some, pick a rep and hand them over. Its rows, hand-over
 * book and features are its own, made again when the size changes.
 */
function ProspectList({ size }: { readonly size: number }): React.JSX.Element {
  const [rep, setRep] = React.useState<string | null>(null);
  const datasetId = prospectDatasetOf(size);
  const source = useShowcaseDatasetSource(datasetId, ProspectRowSchema);
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(datasetId).kpis);
  const server = useShowcaseRowCommands(handOverChanges);
  const [book] = React.useState((): ProspectBook => new ProspectBook(datasetId, server));
  const [features] = React.useState((): readonly DataTableFeature[] => featuresOf(book));

  return (
    <div className="flex flex-col gap-4">
      <ScenarioKpiBand kpis={kpis} label="Intent" />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label htmlFor="prospect-hand-over" className="text-muted-foreground">
          Hand ticked prospects over to
        </label>
        <DataTableChoice
          id="prospect-hand-over"
          className="min-w-44"
          value={rep}
          placeholder="Pick a rep"
          options={REP_OPTIONS}
          onPick={(option: DataTableChoiceOption): void => {
            setRep(option.value);
            book.pick(option.value);
          }}
        />
      </div>
      <DataTable
        source={source}
        columns={COLUMNS}
        getRowId={prospectId}
        features={features}
        initialState={INITIAL_STATE}
        aria-label="Prospects"
      />
    </div>
  );
}

/**
 * The prospect database: a size picker over the list. It opens on 10,000 prospects; 50,000 is the dataset's full
 * list, and the window keeps either smooth. A new size makes a new list, so its hand-overs start afresh. A test picks
 * two small sizes instead.
 */
export function DataTableScenario23Example({
  openingSize = PROSPECT_OPENING_SIZE,
  fullSize = PROSPECT_FULL_SIZE,
}: {
  readonly openingSize?: number;
  readonly fullSize?: number;
}): React.JSX.Element {
  const [size, setSize] = React.useState(openingSize);
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label htmlFor="prospect-size" className="text-muted-foreground">
          Prospects in the list
        </label>
        <DataTableChoice<SizeOption>
          id="prospect-size"
          className="min-w-28 tabular-nums"
          value={String(size)}
          options={[openingSize, fullSize].map((option: number): SizeOption => ({
            value: String(option),
            label: option.toLocaleString("en-MY"),
            size: option,
          }))}
          onPick={(option: SizeOption): void => setSize(option.size)}
        />
      </div>
      <ProspectList key={size} size={size} />
    </div>
  );
}
