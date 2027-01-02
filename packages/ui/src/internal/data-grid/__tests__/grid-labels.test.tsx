import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels/all-language-packs";
import { type RowData, rowSortingFeature, type SortingState } from "@tanstack/react-table";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { type GridFeature, localisedGridFeature, localiseGridFeatures } from "../grid-feature";
import type { DataGridLabels } from "../grid-labels";
import { type GridColumnDef, type GridHandle, useGrid } from "../use-grid";

interface Todo {
  readonly id: string;
  readonly title: string;
}

const data: readonly Todo[] = [{ id: "1", title: "Buy milk" }];
const columns: readonly GridColumnDef<Todo>[] = [{ accessorKey: "title", header: "Title", meta: { label: "Title" } }];

/** A pack whose core copy says `empty` for an empty body. */
function packSaying(empty: string): DataGridLabels {
  const pack = UI_KIT_LANGUAGE_PACKS.ms.dataGrid;
  return { ...pack, grid: { ...pack.grid, empty } };
}

/** The words a feature under test is built with. */
interface NoteLabels {
  readonly note: string;
}

/**
 * A feature with words: a leading column named by them, a slot that says them, and a column transform that records
 * them. It reads the core `empty` copy as its words, and the consumer's `note` over it.
 */
function noteFeature(note?: string, builds: string[] = []): GridFeature {
  return localisedGridFeature(
    (pack): NoteLabels => ({ note: pack?.grid.empty ?? "English note", ...(note === undefined ? {} : { note }) }),
    (labels: NoteLabels): GridFeature => {
      builds.push(labels.note);
      return {
        id: "note",
        requires: [],
        tableFeatures: { rowSortingFeature },
        slots: {
          toolbarStart: () => labels.note,
          leadingColumns: <TData extends RowData>(): GridColumnDef<TData>[] => [
            { id: "note", header: labels.note, meta: { label: labels.note } },
          ],
        },
        transformColumns: <TData extends RowData>(all: readonly GridColumnDef<TData>[]): readonly GridColumnDef<TData>[] => all,
      };
    },
  );
}

describe("localisedGridFeature", () => {
  it("is built in English first, and again for a pack with the pack's words", () => {
    const feature = noteFeature();
    const english = feature.slots?.leadingColumns?.<Todo>().at(0)?.meta?.label;
    const malay = feature.localise?.(packSaying("Tiada baris")).slots?.leadingColumns?.<Todo>().at(0)?.meta?.label;
    expect(english).toBe("English note");
    expect(malay).toBe("Tiada baris");
  });

  it("keeps the consumer's own words over the pack's", () => {
    const feature = noteFeature("Mine");
    expect(feature.localise?.(packSaying("Tiada baris")).slots?.leadingColumns?.<Todo>().at(0)?.meta?.label).toBe("Mine");
  });
});

describe("localiseGridFeatures", () => {
  it("leaves the list as it is without a pack", () => {
    const features = [noteFeature()];
    expect(localiseGridFeatures(features, null)).toBe(features);
  });

  it("builds each feature with words for the pack, and keeps one without words", () => {
    const plain: GridFeature = { id: "plain", requires: [], tableFeatures: {} };
    const [note, kept] = localiseGridFeatures([noteFeature(), plain], packSaying("Tiada baris"));
    expect(note?.slots?.leadingColumns?.<Todo>().at(0)?.meta?.label).toBe("Tiada baris");
    expect(kept).toBe(plain);
  });
});

describe("useGrid with a language pack", () => {
  /** Renders `useGrid` over the todos with a note feature, under `labels`. */
  function renderWithPack(initial: DataGridLabels | null, builds: string[] = []) {
    const features = [noteFeature(undefined, builds)];
    return renderHook(
      ({ labels }: { readonly labels: DataGridLabels | null }) =>
        useGrid<Todo>({
          data,
          columns,
          getRowId: (todo: Todo): string => todo.id,
          features,
          warnings: createMemoryGridWarnings(),
          labels,
        }),
      { initialProps: { labels: initial } },
    );
  }

  /** The leading column's header as the table has it. */
  function leadingHeader(result: { readonly current: GridHandle<Todo> }): string | undefined {
    return result.current.table.getAllLeafColumns().at(0)?.columnDef.meta?.label;
  }

  it("reads as built without a pack", () => {
    const { result } = renderWithPack(null);
    expect(leadingHeader(result)).toBe("English note");
    expect(result.current.slots.at(0)?.toolbarStart).toBeDefined();
  });

  it("takes its slots and columns from the pack's words", () => {
    const { result } = renderWithPack(packSaying("Tiada baris"));
    expect(leadingHeader(result)).toBe("Tiada baris");
  });

  it("follows a language change and keeps the state", () => {
    const builds: string[] = [];
    const { result, rerender } = renderWithPack(packSaying("Tiada baris"), builds);
    const sorted: SortingState = [{ id: "title", desc: true }];
    act((): void => result.current.update("sorting", sorted, "user"));

    const chinese = packSaying("没有行");
    rerender({ labels: chinese });

    expect(leadingHeader(result)).toBe("没有行");
    expect(result.current.features.has("note")).toBe(true);
    expect(result.current.state.sorting).toStrictEqual(sorted);
    // English once for the setup, then once per pack: a re-render with the same pack builds nothing.
    rerender({ labels: chinese });
    expect(builds).toStrictEqual(["English note", "Tiada baris", "没有行"]);
  });
});
