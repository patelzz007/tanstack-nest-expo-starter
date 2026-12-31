import type { Activity, ActivityAction } from "@repo/contracts/admin";
import { IconTile, type IconTileTone } from "@repo/ui/components/icon-tile";
import { ArchiveRestore, Eraser, Lock, LockOpen, type LucideIcon, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import type { JSX } from "react";

import { TimeAgo } from "./time-ago";

/** The sign in front of an entry, so that a kind of change can be found at a glance. */
const SIGNS: Readonly<Record<ActivityAction, { readonly icon: LucideIcon; readonly tone: IconTileTone }>> = {
  created: { icon: Plus, tone: "green" },
  updated: { icon: Pencil, tone: "blue" },
  deleted: { icon: Trash2, tone: "orange" },
  restored: { icon: ArchiveRestore, tone: "teal" },
  purged: { icon: Eraser, tone: "red" },
  locked: { icon: Lock, tone: "violet" },
  unlocked: { icon: LockOpen, tone: "neutral" },
  reset: { icon: RotateCcw, tone: "yellow" },
};

/** What a change did to a todo, from what it said before and says now. */
function describeUpdate({ todo, previous }: Activity, name: string): string {
  if (todo === null || previous === null) return `Changed ${name}`;

  const mark = todo.done ? "done" : "not done";
  const isMarked = todo.done !== previous.done;
  if (todo.title !== previous.title) {
    const renamed = `Renamed “${previous.title}” to ${name}`;
    return isMarked ? `${renamed} and marked it as ${mark}` : renamed;
  }
  return isMarked ? `Marked ${name} as ${mark}` : `Saved ${name} without a change`;
}

/** What happened, as a sentence. */
export function describeActivity(activity: Activity): string {
  const name = activity.todo === null ? "a todo" : `“${activity.todo.title}”`;

  switch (activity.action) {
    case "created":
      return `Added ${name}`;
    case "updated":
      return describeUpdate(activity, name);
    case "deleted":
      return `Moved ${name} to the trash`;
    case "restored":
      return `Restored ${name} from the trash`;
    case "purged":
      return `Deleted ${name} for good`;
    case "locked":
      return `Locked ${name}`;
    case "unlocked":
      return `Unlocked ${name}`;
    case "reset":
      return "Put the starting data back";
  }
}

/** Entries of the activity log, the newest first. */
export function ActivityList({ entries }: { readonly entries: readonly Activity[] }): JSX.Element {
  return (
    <ol className="flex flex-col divide-y">
      {entries.map((entry): JSX.Element => {
        const { icon: Icon, tone } = SIGNS[entry.action];
        return (
          <li key={entry.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
            <IconTile tone={tone} size="sm">
              <Icon />
            </IconTile>
            <div className="min-w-0 text-sm">
              <p className="wrap-anywhere">{describeActivity(entry)}</p>
              <p className="text-muted-foreground">
                <TimeAgo epochMs={entry.at} />
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
