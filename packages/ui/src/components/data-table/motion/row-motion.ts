// What the DataTable's rows do between two renders (rule 48; #51 polish): which rows fade in, which glide to their new
// place (FLIP), which fade out where they were, and which flash their new status. It is a pure plan over two frames
// (the rows drawn and where, before and after a change), so every rule is tested without a browser; `use-row-motion`
// measures the frames and plays the plan with the Web Animations API.
//
// The rules: motion only follows a change the reader made (it never runs on the first render, so a server-rendered
// table hydrates still); reduced motion, a windowed body and a scroll in progress get none; a whole page replaced fades
// in without ghosts; and no animation ever covers more rows than a reader can follow.

import { MOTION, type Motion } from "@repo/tokens";

/** The rows drawn after one commit: their keys in display order, each one's top (px, from the table's top) and status. */
export interface RowMotionFrame {
  /** Each drawn row's key, in display order (`row:<id>`, or `detail:<id>` for the panel below a row). */
  readonly keys: readonly string[];
  /** Each row's top, relative to the table, untransformed. */
  readonly tops: ReadonlyMap<string, number>;
  /** Each row's `data-status` (the row-status feature), when it has one. */
  readonly statuses: ReadonlyMap<string, string>;
  /** The rows the reader can see: only they animate. */
  readonly visible: ReadonlySet<string>;
}

/** Why the rows hold still. */
export type RowMotionStillReason = "first" | "reduced" | "unsupported" | "windowed" | "scrolling" | "unchanged";

/** What the rows do after a change. */
export type RowMotionPlan =
  | { readonly kind: "still"; readonly reason: RowMotionStillReason }
  | {
      readonly kind: "animate";
      /** New rows, which fade in. */
      readonly entering: readonly string[];
      /** Rows that stayed and moved, each with how far it moved (px, old top minus new top). */
      readonly moving: readonly { readonly key: string; readonly delta: number }[];
      /** Rows that went, which fade out where they were (at their old top). */
      readonly leaving: readonly { readonly key: string; readonly top: number }[];
      /** Rows whose status just became saved or refused, which flash that tone. */
      readonly flashing: readonly { readonly key: string; readonly tone: RowFlashTone }[];
    };

/** The tone a row flashes when its status changes. */
export type RowFlashTone = "saved" | "error";

/** What the plan needs to know beyond the two frames. */
export interface RowMotionContext {
  /** The reader asked for reduced motion. */
  readonly reduced: boolean;
  /** The browser has the Web Animations API. */
  readonly supported: boolean;
  /** The body is windowed (virtualised rows or columns), where rows mount and unmount as the reader scrolls. */
  readonly windowed: boolean;
  /** The reader scrolled a moment ago: motion never plays during a scroll. */
  readonly scrolling: boolean;
  /** Rows move only inside the visible band: a row whose move is longer than this (px) jumps. */
  readonly visibleHeight: number;
  /** Whether a row may glide to its new place; off where another part moves the rows (dragging to reorder). */
  readonly moves: boolean;
}

/** The most rows one change animates in all; a bigger change (a page of 100 rows) simply appears. */
export const ROW_MOTION_LIMIT = 80;

/** The most rows that fade out in place; more (collapsing a large group) just go, while the rest close the gap. */
export const ROW_GHOST_LIMIT = 12;

/** How long, in ms, after a scroll the rows still hold still. */
export const ROW_MOTION_SCROLL_QUIET = 150;

/** A cubic-bezier token spelled for the Web Animations API. */
function easingOf(curve: Motion[keyof Motion]): string {
  return `cubic-bezier(${[curve.x1, curve.y1, curve.x2, curve.y2].map(String).join(", ")})`;
}

/**
 * Each row animation's duration (ms) and easing. All are under 300 ms (rules 38 and 48) and none bounces: entering and
 * moving rows decelerate into place (`ease-emphasized-enter`), leaving rows accelerate out (`ease-emphasized-exit`).
 */
export const ROW_MOTION = {
  enter: { duration: 180, easing: easingOf(MOTION["ease-emphasized-enter"]) },
  move: { duration: 220, easing: easingOf(MOTION["ease-emphasized-enter"]) },
  exit: { duration: 140, easing: easingOf(MOTION["ease-emphasized-exit"]) },
  flash: { duration: 280, easing: easingOf(MOTION["ease-emphasized-enter"]) },
} satisfies Record<string, { readonly duration: number; readonly easing: string }>;

const FLASH_TONES: ReadonlyMap<string, RowFlashTone> = new Map<string, RowFlashTone>([
  ["saved", "saved"],
  ["error", "error"],
]);

/** The rows of `next` whose status turned saved or refused since `previous`. */
function flashesOf(
  previous: RowMotionFrame,
  next: RowMotionFrame,
): readonly { readonly key: string; readonly tone: RowFlashTone }[] {
  return next.keys.flatMap((key: string): readonly { readonly key: string; readonly tone: RowFlashTone }[] => {
    const status = next.statuses.get(key);
    const tone = status === undefined ? undefined : FLASH_TONES.get(status);
    if (tone === undefined || !previous.tops.has(key) || previous.statuses.get(key) === status) return [];
    return [{ key, tone }];
  });
}

/** Why the rows hold still in `context`, or `null` when they may move. */
function stillReasonOf(context: RowMotionContext): RowMotionStillReason | null {
  if (context.reduced) return "reduced";
  if (!context.supported) return "unsupported";
  if (context.windowed) return "windowed";
  if (context.scrolling) return "scrolling";
  return null;
}

/** What the rows do between `previous` (`null` on the first render) and `next`. */
export function planRowMotion(previous: RowMotionFrame | null, next: RowMotionFrame, context: RowMotionContext): RowMotionPlan {
  if (previous === null) return { kind: "still", reason: "first" };
  const reason = stillReasonOf(context);
  return reason === null ? changesOf(previous, next, context) : { kind: "still", reason };
}

/** The rows' changes between two frames, within the limits. */
function changesOf(previous: RowMotionFrame, next: RowMotionFrame, context: RowMotionContext): RowMotionPlan {
  const entering = next.keys.filter((key: string): boolean => !previous.tops.has(key) && next.visible.has(key));
  // The maps keep the display order they were filled in.
  const kept = [...next.tops].flatMap(
    ([key, after]: readonly [string, number]): readonly { readonly key: string; readonly delta: number }[] => {
      const before = previous.tops.get(key);
      return before === undefined ? [] : [{ key, delta: before - after }];
    },
  );
  const gone = [...previous.tops].flatMap(
    ([key, top]: readonly [string, number]): readonly { readonly key: string; readonly top: number }[] =>
      next.tops.has(key) || !previous.visible.has(key) ? [] : [{ key, top }],
  );
  const flashing = flashesOf(previous, next);
  const moving = context.moves
    ? kept.filter(
        ({ key, delta }: { readonly key: string; readonly delta: number }): boolean =>
          (next.visible.has(key) || previous.visible.has(key)) &&
          Math.abs(delta) >= 1 &&
          Math.abs(delta) <= context.visibleHeight,
      )
    : [];
  // A whole page replaced (paging, a new search) has nothing to move or leave: the new rows fade in and that is all.
  const leaving = kept.length === 0 || gone.length > ROW_GHOST_LIMIT ? [] : gone;
  const count = entering.length + moving.length + leaving.length;
  if (count === 0 && flashing.length === 0) return { kind: "still", reason: "unchanged" };
  if (count > ROW_MOTION_LIMIT) return { kind: "animate", entering: [], moving: [], leaving: [], flashing };
  return { kind: "animate", entering, moving, leaving, flashing };
}
