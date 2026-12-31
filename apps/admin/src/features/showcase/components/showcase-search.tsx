import {
  Autocomplete,
  AutocompleteCollection,
  AutocompleteContent,
  AutocompleteEmpty,
  AutocompleteGroup,
  AutocompleteGroupLabel,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteList,
} from "@repo/ui/components/autocomplete";
import { Kbd } from "@repo/ui/components/kbd";
import { useFocusShortcut } from "@repo/ui/hooks/use-focus-shortcut";
import { useNavigate } from "@tanstack/react-router";
import { SearchIcon } from "lucide-react";
import { useCallback, useMemo, useRef, useState, type ComponentProps, type ReactElement } from "react";

import {
  buildShowcaseSearchEntries,
  searchShowcase,
  type ShowcaseSearchEntry,
  type ShowcaseSearchKind,
} from "../utils/showcase-search-index";

/** The key that focuses the search from anywhere on the page. */
const FOCUS_KEY = "s";
const PLACEHOLDER = "Search components and features…";
const GROUP_TITLES: Readonly<Record<ShowcaseSearchKind, string>> = { component: "Components", feature: "Features" };
const GROUP_ORDER: readonly ShowcaseSearchKind[] = ["component", "feature"];

/** One group of results, in the shape the autocomplete renders groups from. */
interface ResultGroup {
  readonly group: string;
  readonly items: readonly ShowcaseSearchEntry[];
}

type ValueChangeHandler = NonNullable<ComponentProps<typeof Autocomplete>["onValueChange"]>;

/** The results, split into components and features (empty groups left out). */
export function groupShowcaseResults(results: readonly ShowcaseSearchEntry[]): ResultGroup[] {
  return GROUP_ORDER.map((kind: ShowcaseSearchKind): ResultGroup => ({
    group: GROUP_TITLES[kind],
    items: results.filter((entry: ShowcaseSearchEntry): boolean => entry.kind === kind),
  })).filter((group: ResultGroup): boolean => group.items.length > 0);
}

function entryKey(entry: ShowcaseSearchEntry): string {
  return entry.key;
}

function renderEntry(entry: ShowcaseSearchEntry): ReactElement {
  return (
    <AutocompleteItem key={entry.key} value={entry} className="flex items-center justify-between gap-3">
      <span className="truncate font-medium">{entry.title}</span>
      <span className="shrink-0 truncate text-xs text-muted-foreground">
        {entry.kind === "feature" ? entry.componentName : entry.familyTitle}
      </span>
    </AutocompleteItem>
  );
}

function renderGroup(group: ResultGroup): ReactElement {
  return (
    <AutocompleteGroup key={group.group} items={group.items}>
      <AutocompleteGroupLabel className="sticky top-0 z-10 bg-popover py-2 text-xs font-medium text-muted-foreground">
        {group.group}
      </AutocompleteGroupLabel>
      <AutocompleteCollection>{renderEntry}</AutocompleteCollection>
    </AutocompleteGroup>
  );
}

/** The showcase's search: it finds a component or any one of its features and opens it. `S` focuses it. */
export function ShowcaseSearch(): ReactElement {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement | null>(null);
  useFocusShortcut(inputRef, FOCUS_KEY);

  const entries = useMemo((): ShowcaseSearchEntry[] => buildShowcaseSearchEntries(), []);
  const entriesByKey = useMemo(
    (): ReadonlyMap<string, ShowcaseSearchEntry> =>
      new Map(entries.map((entry: ShowcaseSearchEntry): [string, ShowcaseSearchEntry] => [entry.key, entry])),
    [entries],
  );
  const [query, setQuery] = useState<string>("");
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const groups = useMemo((): ResultGroup[] => groupShowcaseResults(searchShowcase(entries, query)), [entries, query]);
  const hasQuery = query.trim().length > 0;

  const handleValueChange = useCallback<ValueChangeHandler>(
    (value, details): void => {
      const picked = details.reason === "item-press" ? entriesByKey.get(value) : undefined;
      if (picked === undefined) {
        setQuery(value);
        setIsOpen(value.trim().length > 0);
        return;
      }
      setQuery("");
      setIsOpen(false);
      inputRef.current?.blur();
      const hash = picked.anchor ?? "";
      void navigate(
        picked.part === undefined
          ? { to: "/components/$family", params: { family: picked.slug }, hash }
          : { to: "/components/$family/$part", params: { family: picked.slug, part: picked.part }, hash },
      );
    },
    [entriesByKey, navigate],
  );

  return (
    <search className="relative flex w-full max-w-2xl items-center">
      <Autocomplete
        items={groups}
        value={query}
        onValueChange={handleValueChange}
        open={isOpen ? hasQuery : false}
        onOpenChange={setIsOpen}
        itemToStringValue={entryKey}
        filter={null}
      >
        <SearchIcon aria-hidden="true" className="pointer-events-none absolute start-3 z-10 size-4 text-muted-foreground" />
        <AutocompleteInput
          ref={inputRef}
          aria-label="Search components and features"
          aria-keyshortcuts="S"
          placeholder={PLACEHOLDER}
          className="ps-9 pe-10"
        />
        <Kbd aria-hidden="true" className="pointer-events-none absolute end-3">
          {FOCUS_KEY.toUpperCase()}
        </Kbd>
        <AutocompleteContent>
          {groups.length === 0 ? (
            <AutocompleteEmpty>No component or feature matches.</AutocompleteEmpty>
          ) : (
            <AutocompleteList>{renderGroup}</AutocompleteList>
          )}
        </AutocompleteContent>
      </Autocomplete>
    </search>
  );
}
