"use client";

// Plays the DataTable's row motion (`row-motion.ts`) after each commit, with the Web Animations API: it measures where
// every drawn row is, asks the plan what changed, and animates only `transform` and `opacity` (and a status flash's
// background), so no animation lays the table out again. Nothing waits on it: the rows are already in their new
// place and take input at once; the animation only shows where they came from.

import { prefersReducedMotion } from "@repo/ui/lib/core/theme-transition";
import * as React from "react";
import { z } from "zod";

import { planRowMotion, ROW_MOTION, ROW_MOTION_SCROLL_QUIET, type RowMotionFrame, type RowMotionPlan } from "./row-motion";

/** An element the Web Animations API can animate (jsdom has none). */
const AnimatableSchema = z.object({ animate: z.function() });

/** The rows the motion follows: the body's own rows and detail panels, never a nested table's, nor the sticky pinned rows. */
const ROW_SELECTOR =
  ":scope > tbody > tr[data-row-id]:not([data-pinned]), :scope > tbody > tr[data-detail-for], :scope > tbody > tr[data-motion-group]";

/** The options of `useRowMotion`. */
export interface RowMotionOptions {
  readonly table: React.RefObject<HTMLTableElement | null>;
  readonly viewport: React.RefObject<HTMLDivElement | null>;
  /** The body is windowed: its rows come and go as the reader scrolls, so they never animate. */
  readonly windowed: boolean;
  /** Rows may glide to a new place; off where another part moves them (dragging to reorder). */
  readonly moves: boolean;
}

/** One commit's rows: the frame the plan reads, and each row's element, which a later frame fades out if it goes. */
export interface MeasuredRows {
  readonly frame: RowMotionFrame;
  readonly elements: ReadonlyMap<string, HTMLTableRowElement>;
}

/** A drawn row's motion key: `row:<id>`, `detail:<id>` for the panel below a row, or `group:<id>` for a group's row. */
export function rowMotionKeyOf(element: HTMLTableRowElement): string {
  const detail = element.dataset["detailFor"];
  // A grouped view's group row moves as its records do (analytics/analytics-rows.tsx).
  const group = element.dataset["motionGroup"];
  if (group !== undefined) return `group:${group}`;
  return detail === undefined ? `row:${element.dataset["rowId"] ?? ""}` : `detail:${detail}`;
}

/** The most rows measured after a commit; a longer body (no paging, no windowing) never animates. */
export const ROW_MEASURE_LIMIT = 500;

/**
 * Where `rows` (the table's) are now and which of them the band the reader sees (`visible`, in page coordinates)
 * shows. A row's top is its layout offset in the table (`offsetTop`), which a running animation's transform does not
 * change, so a commit in the middle of a glide measures where the row is, not where it is drawn.
 */
export function measureRows(
  table: HTMLTableElement,
  rows: readonly HTMLTableRowElement[],
  visible: { readonly top: number; readonly bottom: number },
): MeasuredRows {
  const origin = table.getBoundingClientRect().top;
  const keys: string[] = [];
  const tops = new Map<string, number>();
  const statuses = new Map<string, string>();
  const shown = new Set<string>();
  const elements = new Map<string, HTMLTableRowElement>();
  for (const element of rows) {
    const key = rowMotionKeyOf(element);
    const top = element.offsetTop;
    keys.push(key);
    tops.set(key, top);
    elements.set(key, element);
    const status = element.dataset["status"];
    if (status !== undefined) statuses.set(key, status);
    if (origin + top + element.offsetHeight > visible.top && origin + top < visible.bottom) shown.add(key);
  }
  return { frame: { keys, tops, statuses, visible: shown }, elements };
}

/** The band of the page the reader sees through `viewport`. */
function visibleBandOf(viewport: HTMLElement): { readonly top: number; readonly bottom: number } {
  const rect = viewport.getBoundingClientRect();
  return { top: Math.max(rect.top, 0), bottom: Math.min(rect.bottom, window.innerHeight) };
}

/**
 * A still copy of a row that has gone, drawn over the table where the row was, so it can fade out there. It is a table
 * of its own (a row needs one) with the table's current column widths, hidden from assistive technology and inert.
 */
export function ghostOf(row: HTMLTableRowElement, table: HTMLTableElement, top: number): HTMLTableElement {
  const ghost = document.createElement("table");
  ghost.setAttribute("aria-hidden", "true");
  ghost.inert = true;
  ghost.dataset["slot"] = "data-table-ghost";
  ghost.className = table.className;
  ghost.style.cssText = `position:absolute;top:${String(table.offsetTop + top)}px;inset-inline-start:${String(table.offsetLeft)}px;width:${String(table.offsetWidth)}px;table-layout:fixed;pointer-events:none;margin:0`;
  const columns = document.createElement("colgroup");
  for (const head of table.querySelectorAll<HTMLTableCellElement>(":scope > thead > tr:last-child > th")) {
    const column = document.createElement("col");
    column.style.width = `${String(head.offsetWidth)}px`;
    columns.append(column);
  }
  const body = document.createElement("tbody");
  body.append(row.cloneNode(true));
  // No id twice in the page, not even for a moment.
  for (const named of body.querySelectorAll("[id]")) named.removeAttribute("id");
  ghost.append(columns, body);
  return ghost;
}

/** Starts `plan` on the rows, keeping each animation in `running` so the next change can stop it first. */
export function playRowMotion(
  plan: Extract<RowMotionPlan, { readonly kind: "animate" }>,
  rows: MeasuredRows,
  gone: ReadonlyMap<string, HTMLTableRowElement>,
  parts: { readonly table: HTMLTableElement; readonly viewport: HTMLElement },
  running: Animation[],
): void {
  for (const key of plan.entering) {
    const element = rows.elements.get(key);
    if (element !== undefined) running.push(element.animate([{ opacity: 0 }, { opacity: 1 }], ROW_MOTION.enter));
  }
  for (const { key, delta } of plan.moving) {
    const element = rows.elements.get(key);
    if (element !== undefined) {
      running.push(element.animate([{ transform: `translateY(${String(delta)}px)` }, { transform: "none" }], ROW_MOTION.move));
    }
  }
  for (const { key, top } of plan.leaving) {
    const element = gone.get(key);
    if (element !== undefined) {
      const ghost = ghostOf(element, parts.table, top);
      parts.viewport.append(ghost);
      const fade = ghost.animate([{ opacity: 1 }, { opacity: 0 }], { ...ROW_MOTION.exit, fill: "forwards" });
      const remove = (): void => ghost.remove();
      fade.finished.then(remove, remove);
      running.push(fade);
    }
  }
  const style = getComputedStyle(parts.viewport);
  for (const { key, tone } of plan.flashing) {
    const tint = style.getPropertyValue(`--data-table-flash-${tone}`).trim();
    const element = rows.elements.get(key);
    if (tint !== "" && element !== undefined) {
      // The cells flash, not the row, so a pinned cell (which paints its own surface) flashes with the rest.
      for (const cell of element.querySelectorAll<HTMLTableCellElement>(":scope > td")) {
        running.push(cell.animate([{ backgroundColor: tint }, {}], ROW_MOTION.flash));
      }
    }
  }
}

/** Remembers when `viewport` (or the page) last scrolled, so that no row animates during a scroll. */
function useLastScroll(viewport: React.RefObject<HTMLDivElement | null>): React.RefObject<number> {
  const last = React.useRef(Number.NEGATIVE_INFINITY);
  React.useEffect((): (() => void) => {
    const root = viewport.current;
    /** Notes the time of a scroll. */
    const note = (): void => {
      last.current = performance.now();
    };
    root?.addEventListener("scroll", note, { passive: true });
    window.addEventListener("scroll", note, { passive: true });
    return (): void => {
      root?.removeEventListener("scroll", note);
      window.removeEventListener("scroll", note);
    };
  }, [viewport]);
  return last;
}

/**
 * Animates the DataTable's rows after each change (`row-motion.ts`): rows that appear fade in, rows that stay glide to
 * their new place, rows that go fade out where they were, and a row that is saved or refused flashes that tone. The
 * first render, reduced motion, a windowed body and a scroll in progress hold still.
 */
export function useRowMotion(options: RowMotionOptions): void {
  const { table, viewport, windowed, moves } = options;
  const previous = React.useRef<MeasuredRows | null>(null);
  const running = React.useRef<Animation[]>([]);
  const lastScroll = useLastScroll(viewport);

  React.useLayoutEffect((): void => {
    const tableElement = table.current;
    const viewportElement = viewport.current;
    const drawn = tableElement === null ? [] : [...tableElement.querySelectorAll<HTMLTableRowElement>(ROW_SELECTOR)];
    if (
      tableElement === null ||
      viewportElement === null ||
      windowed ||
      drawn.length > ROW_MEASURE_LIMIT ||
      !AnimatableSchema.safeParse(tableElement).success ||
      prefersReducedMotion()
    ) {
      // Nothing is measured where nothing will move; the next frame that may move starts as a first render.
      previous.current = null;
      return;
    }
    const band = visibleBandOf(viewportElement);
    const rows = measureRows(tableElement, drawn, band);
    const before = previous.current;
    previous.current = rows;
    // The first frame only records where the rows are: a table never animates as it mounts or hydrates.
    if (before === null) return;
    const plan = planRowMotion(before.frame, rows.frame, {
      reduced: false,
      supported: true,
      windowed: false,
      scrolling: performance.now() - lastScroll.current < ROW_MOTION_SCROLL_QUIET,
      visibleHeight: band.bottom - band.top,
      moves,
    });
    // A commit that changed no row (an announcement, a hover-free re-render) leaves the running motion alone.
    if (plan.kind === "still") return;
    for (const animation of running.current.splice(0)) animation.cancel();
    playRowMotion(plan, rows, before.elements, { table: tableElement, viewport: viewportElement }, running.current);
  });

  React.useEffect(
    (): (() => void) => (): void => {
      for (const animation of running.current.splice(0)) animation.cancel();
    },
    [],
  );
}
