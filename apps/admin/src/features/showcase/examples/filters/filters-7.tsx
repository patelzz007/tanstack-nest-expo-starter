import { type StaffMemberRow, StaffMemberRowSchema } from "@repo/contracts/showcase";
import { Avatar, AvatarFallback } from "@repo/ui/components/avatar";
import { Badge } from "@repo/ui/components/badge";
import { DataTable, pagination, sorting, type DataTableColumnDef, type GridState } from "@repo/ui/components/data-table";
import { Filters } from "@repo/ui/components/filters/filters";
import { createFilterQuery, createFilterRule } from "@repo/ui/components/filters/filters-query";
import type {
  FilterField,
  FilterOption,
  FilterQuery,
  FilterValueDisplayContext,
} from "@repo/ui/components/filters/filters-types";
import { cn } from "@repo/ui/lib/utils";
import { BriefcaseBusinessIcon, CircleDotIcon, GlobeIcon, StarIcon, UserRoundIcon, WifiIcon } from "lucide-react";
import * as React from "react";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";
import { useScopedShowcaseSource } from "@/features/showcase/application/showcase-scoped-source";

import { compileFilterQuery, type CompiledQuery, type FilterFieldMap } from "./filters-grid-filter";

/* -------------------------------------------------------------------------- */
/*                                    Tones                                   */
/* -------------------------------------------------------------------------- */

interface GlyphProps {
  readonly className: string;
}

/** A filled swatch, at c-filters-1's size. */
function Dot({ className }: GlyphProps): React.JSX.Element {
  return <span className={cn("size-2 shrink-0 rounded-full", className)} />;
}

/**
 * Priority's glyph, and the reason it is a star rather than a third `Dot`:
 * Status, Priority and Availability are all "pick some of a short list", so a
 * third coloured circle would have made one chip read as another. A rank is not
 * a state.
 *
 * OUTLINE in all five icon sets, deliberately. lucide, tabler and hugeicons
 * draw their star with a stroke and would take a `fill-current`, but phosphor
 * and remixicon draw theirs as an already filled RING, which no class can
 * solidify. Filling would therefore give three libraries a solid star and two a
 * hollow one, so all five stay hollow.
 *
 * The colour arrives with its own `!`, and the paths are pinned to inherit it,
 * because every style sheet repaints a highlighted row's descendants with
 * `color: var(--accent-foreground)` at a specificity no plain utility beats.
 * Unpinned, the star greys out under the cursor, and each path's `currentColor`
 * resolves against the repaint rather than against the star. Dots never met
 * this: a `bg-*` swatch has no `color` to repaint.
 */
function Star({ className }: GlyphProps): React.JSX.Element {
  return <StarIcon className={cn("shrink-0 **:text-inherit!", className)} />;
}

interface FlagProps {
  readonly code: string;
}

/**
 * The country, drawn the same way in the option row and in the cell. The
 * gallery ships sample data only and fetches nothing, so the country is its
 * ISO code in a small tile rather than a flag image from a CDN.
 */
function Flag({ code }: FlagProps): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-4 min-w-5 shrink-0 items-center justify-center rounded-sm bg-muted px-0.5 text-[length:var(--text-badge-xs)] font-medium text-muted-foreground uppercase"
    >
      {code}
    </span>
  );
}

interface Tone {
  readonly value: string;
  readonly label: string;
  /** A tone token class: `bg-tone-*` for a swatch, `text-tone-*!` for the star. */
  readonly tone: string;
}

/**
 * Three palettes, each settled inside itself, all from the categorical tone
 * tokens so the contrast holds in both themes. Hues repeat ACROSS the sets
 * (active and online are both green, and in a staff table they should be) but
 * never inside one of the two LABEL sets.
 */
const STATUSES: readonly Tone[] = [
  { value: "active", label: "Active", tone: "bg-tone-green" },
  { value: "invited", label: "Invited", tone: "bg-tone-blue" },
  { value: "suspended", label: "Suspended", tone: "bg-tone-red" },
];

const AVAILABILITIES: readonly Tone[] = [
  { value: "online", label: "Online", tone: "bg-tone-green" },
  { value: "away", label: "Away", tone: "bg-tone-yellow" },
  { value: "busy", label: "Busy", tone: "bg-tone-red" },
  { value: "offline", label: "Offline", tone: "bg-muted-foreground" },
];

// Priority is a ramp rather than a set of labels, so its tones run one way,
// cool to hot, and the star wears them as `text-*` carrying its own `!`.
const PRIORITIES: readonly Tone[] = [
  { value: "low", label: "Low", tone: "text-tone-teal!" },
  { value: "medium", label: "Medium", tone: "text-tone-yellow!" },
  { value: "high", label: "High", tone: "text-tone-orange!" },
  { value: "urgent", label: "Urgent", tone: "text-tone-red!" },
];

const ROLES: readonly FilterOption[] = [
  { value: "Product Manager", label: "Product Manager" },
  { value: "Data Scientist", label: "Data Scientist" },
  { value: "Designer", label: "Designer" },
  { value: "Developer", label: "Developer" },
];

const NEUTRAL_DOT = "bg-muted-foreground";
const NEUTRAL_STAR = "text-muted-foreground";
/** Glyphs drawn in a collapsed stack before the count carries the rest. */
const STACK_LIMIT = 4;

const DOTS: ReadonlyMap<string, string> = new Map(
  [...STATUSES, ...AVAILABILITIES].map((tone: Tone): [string, string] => [tone.value, tone.tone]),
);
const STARS: ReadonlyMap<string, string> = new Map(PRIORITIES.map((tone: Tone): [string, string] => [tone.value, tone.tone]));

/* -------------------------------------------------------------------------- */
/*                                  The rows                                  */
/* -------------------------------------------------------------------------- */

/**
 * One member of staff: the API's `staff-directory` dataset. Each `…Rank` is where the value sits on its ladder, so
 * the API sorts the three ranked columns by the ladder, not by the word.
 */
type Staff = StaffMemberRow;

/** The API's dataset of the staff. */
const STAFF_DATASET = "staff-directory";

/**
 * Every country the staff are in, with its ISO code for the tile. Declared, as the roles are: the rows live on the
 * server, and the tests check this list against the countries the API stores, so no option matches nothing.
 */
export const LOCATIONS: readonly FilterOption[] = (
  [
    ["United States", "us"],
    ["United Kingdom", "gb"],
    ["Canada", "ca"],
    ["Australia", "au"],
    ["Germany", "de"],
    ["Malaysia", "my"],
    ["Spain", "es"],
    ["Japan", "jp"],
    ["France", "fr"],
    ["Italy", "it"],
    ["Brazil", "br"],
    ["India", "in"],
  ] satisfies readonly (readonly [string, string])[]
).map(([country, code]): FilterOption => ({ value: country, label: country, icon: <Flag code={code} /> }));

/* -------------------------------------------------------------------------- */
/*                        Stacked value display renderers                     */
/* -------------------------------------------------------------------------- */

interface StackedDotsProps {
  readonly options: readonly FilterOption[];
  readonly empty: string;
}

/**
 * c-filters-1's treatment, reused rather than re-invented: one pick reads as
 * its swatch and its word, several collapse to overlapping swatches plus a
 * count, so the chip is one width whether two statuses are picked or all three.
 * The empty word is a prop because the same renderer serves two fields.
 */
export function StackedDots({ options, empty }: StackedDotsProps): React.JSX.Element {
  const [only] = options;
  if (only === undefined) return <>{empty}</>;
  if (options.length === 1) {
    return (
      <span className="flex items-center gap-1.5">
        <Dot className={DOTS.get(only.value) ?? NEUTRAL_DOT} />
        {only.label}
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1.5">
      <span className="flex items-center">
        {options.slice(0, STACK_LIMIT).map((option: FilterOption): React.JSX.Element => (
          <span
            key={option.value}
            className={cn("-ml-1 size-2.5 rounded-full ring-2 ring-background first:ml-0", DOTS.get(option.value) ?? NEUTRAL_DOT)}
          />
        ))}
      </span>
      <span className="text-xs text-muted-foreground tabular-nums">{options.length}</span>
    </span>
  );
}

interface StackedStarsProps {
  readonly options: readonly FilterOption[];
}

/**
 * The same collapse, in priority's own glyph.
 *
 * Split from `StackedDots` rather than parameterised, because the two glyphs do
 * not stack the same way. A dot cuts itself out of its neighbour with `ring-2
 * ring-background`; a ring around a star draws a rounded RECTANGLE around the
 * icon's box, so these lean on each other far less instead and keep their
 * outlines readable.
 *
 * Priority is one field with one ladder, so this renderer, the table it reads
 * and the empty word it falls back to are kept identical here and in
 * c-filters-1. One concept, one implementation, across both examples. That is
 * also why the empty word is written in rather than taken as a prop the way
 * `StackedDots` above takes its: this renderer serves ONE field, that one
 * serves two.
 */
export function StackedStars({ options }: StackedStarsProps): React.JSX.Element {
  const [only] = options;
  if (only === undefined) return <>any priority</>;
  if (options.length === 1) {
    return (
      <span className="flex items-center gap-1.5">
        <Star className={cn("size-3.5", STARS.get(only.value) ?? NEUTRAL_STAR)} />
        {only.label}
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1.5">
      <span className="flex items-center">
        {options.slice(0, STACK_LIMIT).map((option: FilterOption): React.JSX.Element => (
          <Star key={option.value} className={cn("-ml-0.5 size-3.5 first:ml-0", STARS.get(option.value) ?? NEUTRAL_STAR)} />
        ))}
      </span>
      <span className="text-xs text-muted-foreground tabular-nums">{options.length}</span>
    </span>
  );
}

/** Priority's chip value. */
function renderPriorities({ options }: FilterValueDisplayContext): React.ReactNode {
  return <StackedStars options={options} />;
}

/** Status's chip value. */
function renderStatuses({ options }: FilterValueDisplayContext): React.ReactNode {
  return <StackedDots options={options} empty="any status" />;
}

/** Availability's chip value. */
function renderAvailabilities({ options }: FilterValueDisplayContext): React.ReactNode {
  return <StackedDots options={options} empty="any availability" />;
}

/** A tone as a menu option with its swatch. */
function dotOption(tone: Tone): FilterOption {
  return { value: tone.value, label: tone.label, icon: <Dot className={tone.tone} /> };
}

/** A tone as a menu option with its star. */
function starOption(tone: Tone): FilterOption {
  return { value: tone.value, label: tone.label, icon: <Star className={cn("size-3.5", tone.tone)} /> };
}

/* -------------------------------------------------------------------------- */
/*                                   Schema                                   */
/* -------------------------------------------------------------------------- */

// One field per column, and no field without a column. That is what makes the
// grid underneath a check on the query rather than an illustration beside it:
// every chip narrows something the table prints, and nothing filters on an
// attribute it does not.
//
// Printed is not the same as on screen, and this note used to claim it was. Six
// columns of real content need about 830px, so in a card narrower than that the
// tail of the row sits past the right edge, behind the scroll area's own
// horizontal scrollbar: about one column short at the ~700px catalog width, two
// in a 560px docs frame. The sizes below are each the widest line that column
// actually holds, which is what keeps the overhang to the tail rather than a
// third of the row.
//
// Icon names are written out per library rather than built by a helper: the
// shadcn CLI rewrites these attributes to a real import at install time and
// only accepts string literals, so a shared `icon(...)` factory would break
// `shadcn add` for everyone installing this example.
const FIELDS: readonly FilterField[] = [
  {
    id: "staff",
    label: "Staff",
    type: "text",
    icon: <UserRoundIcon />,
  },
  {
    id: "role",
    label: "Occupation",
    type: "select",
    // Arity, not the field's type, is what opens a multi-select editor: `is any
    // of` takes many values, so a `select` field edits as a checklist under it.
    defaultOperator: "is_any_of",
    options: ROLES,
    // Four rows are read, not searched. The input is hidden rather than
    // removed, so typing still narrows the list.
    searchable: false,
    icon: <BriefcaseBusinessIcon />,
  },
  {
    // A person has ONE priority, so this is a select whose VALUE happens to be
    // a list: `is any of` asks a question about that single rank.
    id: "priority",
    label: "Priority",
    type: "select",
    defaultOperator: "is_any_of",
    options: PRIORITIES.map(starOption),
    // A box that stays gets a word of its own: the wording belongs to the schema.
    placeholder: "Search priority...",
    renderValue: renderPriorities,
    icon: <StarIcon />,
  },
  {
    id: "status",
    label: "Status",
    type: "select",
    defaultOperator: "is_any_of",
    options: STATUSES.map(dotOption),
    searchable: false,
    renderValue: renderStatuses,
    icon: <CircleDotIcon />,
  },
  {
    id: "availability",
    label: "Availability",
    type: "select",
    defaultOperator: "is_any_of",
    options: AVAILABILITIES.map(dotOption),
    searchable: false,
    renderValue: renderAvailabilities,
    icon: <WifiIcon />,
  },
  {
    id: "location",
    label: "Location",
    type: "select",
    defaultOperator: "is_any_of",
    // Twelve countries, so this one keeps its search box.
    options: LOCATIONS,
    placeholder: "Search locations...",
    // A country list carries no order of its own, unlike the ladders above, so
    // it is the one field here that asks for alphabetical.
    sortSelected: "label",
    icon: <GlobeIcon />,
  },
];

/* -------------------------------------------------------------------------- */
/*                          Query tree to server filter                       */
/* -------------------------------------------------------------------------- */

/**
 * The dataset fields each filter field reads. The Staff column prints a name AND an email, so a filter named after it
 * reads both: otherwise it would hide a row whose visible cell holds exactly what was typed. The compiler turns the
 * query into the API's filter; the API filters, sorts, pages and counts.
 */
export const STAFF_FIELDS: FilterFieldMap = new Map<string, readonly string[]>([
  ["staff", ["name", "email"]],
  ["role", ["role"]],
  ["priority", ["priority"]],
  ["status", ["status"]],
  ["availability", ["availability"]],
  ["location", ["location"]],
]);

/* -------------------------------------------------------------------------- */
/*                                 The columns                                */
/* -------------------------------------------------------------------------- */

/** A name's initials, for the avatar. */
function initials(name: string): string {
  return name
    .split(" ")
    .map((part: string): string => part.charAt(0))
    .join("");
}

/** A value's step on its ladder. A value on no step reads as itself, in the neutral tone. */
export function toneOf(ladder: readonly Tone[], value: string, neutral: string): Tone {
  return ladder.find((entry: Tone): boolean => entry.value === value) ?? { value, label: value, tone: neutral };
}
/** Column widths, each the widest line that column actually holds, in pixels. */
const COLUMN_WIDTH = { staff: 200, role: 155, priority: 110, status: 110, availability: 115, location: 140 } satisfies Readonly<
  Record<string, number>
>;

/** The Staff cell: initials, name and email. */
function StaffCell({ person }: { readonly person: Staff }): React.JSX.Element {
  // `min-w-0` on the text block and `truncate` on both lines, because a flex
  // child's default `min-width: auto` refuses to shrink below its content.
  return (
    <div className="flex items-center gap-2.5">
      <Avatar className="size-8 shrink-0">
        <AvatarFallback>{initials(person.name)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <div className="truncate font-medium text-foreground">{person.name}</div>
        <div className="truncate text-xs text-muted-foreground">{person.email}</div>
      </div>
    </div>
  );
}

/** The Priority cell: the star in its ladder's tone, and the word. */
function PriorityCell({ person }: { readonly person: Staff }): React.JSX.Element {
  const tone = toneOf(PRIORITIES, person.priority, NEUTRAL_STAR);
  return (
    <span className="flex items-center gap-1.5">
      <Star className={cn("size-3.5", tone.tone)} />
      {tone.label}
    </span>
  );
}

/**
 * The Status cell. A badge here and a bare swatch in the menu, deliberately: the option row prints the word beside
 * the swatch already.
 */
function StatusCell({ person }: { readonly person: Staff }): React.JSX.Element {
  const tone = toneOf(STATUSES, person.status, NEUTRAL_DOT);
  return (
    <Badge variant="outline" className="gap-1.5">
      <Dot className={tone.tone} />
      {tone.label}
    </Badge>
  );
}

/** The Availability cell: the swatch and the word. */
function AvailabilityCell({ person }: { readonly person: Staff }): React.JSX.Element {
  const tone = toneOf(AVAILABILITIES, person.availability, NEUTRAL_DOT);
  return (
    <span className="flex items-center gap-1.5">
      <Dot className={tone.tone} />
      {tone.label}
    </span>
  );
}

/** The Location cell: the country's code tile and its name. */
function LocationCell({ person }: { readonly person: Staff }): React.JSX.Element {
  return (
    <span className="flex items-center gap-1.5">
      <Flag code={person.flag} />
      {person.location}
    </span>
  );
}

// A string header becomes the table's own sortable column header once `sorting()` is on. The three ranked columns
// sort by their ladder's own order, not by the word: the API sorts by the rank it stores with each row. A module constant: the table rebuilds its columns whenever this
// array changes.
const COLUMNS: readonly DataTableColumnDef<Staff>[] = [
  {
    accessorKey: "name",
    header: "Staff",
    cell: ({ row }): React.JSX.Element => <StaffCell person={row.original} />,
    size: COLUMN_WIDTH.staff,
    enableHiding: false,
  },
  {
    accessorKey: "role",
    header: "Occupation",
    // Wide enough for the longest title on ONE line.
    cell: ({ row }): React.JSX.Element => <span className="whitespace-nowrap">{row.original.role}</span>,
    size: COLUMN_WIDTH.role,
  },
  {
    accessorKey: "priorityRank",
    header: "Priority",
    cell: ({ row }): React.JSX.Element => <PriorityCell person={row.original} />,
    size: COLUMN_WIDTH.priority,
  },
  {
    accessorKey: "statusRank",
    header: "Status",
    cell: ({ row }): React.JSX.Element => <StatusCell person={row.original} />,
    size: COLUMN_WIDTH.status,
  },
  {
    accessorKey: "availabilityRank",
    header: "Availability",
    cell: ({ row }): React.JSX.Element => <AvailabilityCell person={row.original} />,
    size: COLUMN_WIDTH.availability,
  },
  {
    accessorKey: "location",
    header: "Location",
    cell: ({ row }): React.JSX.Element => <LocationCell person={row.original} />,
    size: COLUMN_WIDTH.location,
  },
];

/* -------------------------------------------------------------------------- */
/*                                  The page                                  */
/* -------------------------------------------------------------------------- */

const PAGE_SIZE = 5;
/** Sorting by a header and a pager. At module scope: the table reads its feature list once, on its first render. */
const FEATURES = [sorting(), pagination({ pageSizes: [PAGE_SIZE, 10, 25] })];
/**
 * Sorted by name, five to a page, and compact, because the filter bar above is the subject and the rows are the
 * evidence.
 */
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "name", desc: false }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: PAGE_SIZE },
  density: "compact",
};
const EMPTY_MESSAGE = "No staff match these filters";

const INITIAL_QUERY: FilterQuery = createFilterQuery([
  createFilterRule({
    id: "seed-1",
    path: ["status"],
    operator: "is_any_of",
    value: ["active", "invited"],
  }),
]);

/**
 * Says which chips the table is not applying: the grid protocol has no "does not start with" or "does not end with",
 * so a negated rule of either kind is left out rather than run in the browser. Nothing when every chip is applied.
 */
export function LeftOutNote({ count }: { readonly count: number }): React.JSX.Element | null {
  if (count === 0) return null;
  return (
    <p className="text-sm text-muted-foreground" role="status">
      {count === 1 ? "One negated rule" : `${String(count)} negated rules`} (not starts with, not ends with) can't run on the
      server yet, so the table leaves {count === 1 ? "it" : "them"} out.
    </p>
  );
}

/** The row's id. */
function staffRowId(row: Staff): string {
  return row.id;
}

/** A staff table under a filter bar: every chip narrows a column the table prints, on the server. */
export function Filters7Example(): React.JSX.Element {
  const [query, setQuery] = React.useState<FilterQuery>(INITIAL_QUERY);
  // The chips as the API's filter, joined to the table's own query: the API filters, sorts, pages and counts.
  const compiled = React.useMemo((): CompiledQuery => compileFilterQuery(query, STAFF_FIELDS), [query]);
  const source = useScopedShowcaseSource(useShowcaseDatasetSource(STAFF_DATASET, StaffMemberRowSchema), compiled.filter);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <Filters fields={FIELDS} query={query} onQueryChange={setQuery} showClear />
      <LeftOutNote count={compiled.leftOut} />
      <DataTable
        source={source}
        columns={COLUMNS}
        getRowId={staffRowId}
        features={FEATURES}
        initialState={INITIAL_STATE}
        emptyMessage={EMPTY_MESSAGE}
        aria-label="Staff"
      />
    </div>
  );
}
