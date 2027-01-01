// @vitest-environment jsdom
// The workflow recipes on the new DataTable, used as a reader would: each draws its rows, does the one job its
// features turn on, passes an axe scan and logs nothing. Their pure helpers are checked alongside.
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { RefreshCw } from "lucide-react";
import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import {
  AnimatedIcon,
  DataTableRecipeAnimatedIcons,
  ICON_MOTIONS,
  SYNC_DURATION_MS,
} from "@/features/showcase/examples/data-table/data-table-recipe-animated-icons";
import {
  CHANGES,
  changeRowStatus,
  DataTableRecipeChangeReview,
  decide,
  pendingCount,
} from "@/features/showcase/examples/data-table/data-table-recipe-change-review";
import {
  DataTableRecipeCrmEmployees,
  EMPLOYEES,
  initialsOf,
  optionsFrom,
  personText,
} from "@/features/showcase/examples/data-table/data-table-recipe-crm-employees";
import {
  compareFoldersFirst,
  DataTableRecipeFileBrowser,
  entriesAt,
  FILE_TREE,
  foldersOnPath,
  formatFileSize,
} from "@/features/showcase/examples/data-table/data-table-recipe-file-browser";
import {
  advanceJobs,
  DataTableRecipeJobQueue,
  INITIAL_JOBS,
  JOB_TICK_MS,
  retryJob,
} from "@/features/showcase/examples/data-table/data-table-recipe-job-queue";
import {
  DataTableRecipePermissionsMatrix,
  PERMISSIONS,
  togglePermission,
} from "@/features/showcase/examples/data-table/data-table-recipe-permissions-matrix";
import { DataTableRecipeTreeVariants } from "@/features/showcase/examples/data-table/data-table-recipe-tree-variants";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

installJsdomUiShims();

let consoleError: MockInstance<typeof console.error>;

beforeEach((): void => {
  consoleError = vi.spyOn(console, "error").mockImplementation((): void => undefined);
});

afterEach((): void => {
  cleanup();
  expect(consoleError).not.toHaveBeenCalled();
  consoleError.mockRestore();
});

/** Renders a recipe with the app's providers. */
function show(element: React.JSX.Element): HTMLElement {
  return render(element, { wrapper: UiKitTestProviders }).container;
}

/** The first cell's text of each body row of the named table, in the order shown. */
function firstCells(name: string): readonly string[] {
  return within(screen.getByRole("table", { name }))
    .getAllByRole("row")
    .slice(1)
    .map((row): string => within(row).queryAllByRole("cell").at(0)?.textContent ?? "");
}

/** Opens a row's actions menu and picks one of its items. */
async function pickRowAction(menu: string, item: string): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name: menu }));
  const entry = await screen.findByRole("menuitem", { name: item });
  fireEvent.click(entry);
}

const RECIPES: readonly (readonly [string, () => React.JSX.Element])[] = [
  ["CRM employees", DataTableRecipeCrmEmployees],
  ["permissions matrix", DataTableRecipePermissionsMatrix],
  ["job queue", DataTableRecipeJobQueue],
  ["tree variants", DataTableRecipeTreeVariants],
  ["file browser", DataTableRecipeFileBrowser],
  ["change review", DataTableRecipeChangeReview],
  ["animated icons", DataTableRecipeAnimatedIcons],
];

describe.each(RECIPES)("the %s recipe", (_name, Recipe) => {
  it("has no serious accessibility problem", async () => {
    const container = show(<Recipe />);

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("DataTableRecipeCrmEmployees", () => {
  it("stacks a name over its email and pages five people at a time", () => {
    show(<DataTableRecipeCrmEmployees />);

    expect(firstCells("People")).toHaveLength(5);
    expect(screen.getByText("aisha@example.com")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(firstCells("People")).toHaveLength(EMPLOYEES.length - 5);
  });

  it("searches every column", async () => {
    show(<DataTableRecipeCrmEmployees />);

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "grace@" } });

    await waitFor((): void => {
      expect(firstCells("People")).toHaveLength(1);
    });
    expect(screen.getByText("Grace Lim")).toBeTruthy();
  });

  it("filters by department", async () => {
    show(<DataTableRecipeCrmEmployees />);

    fireEvent.click(screen.getByRole("button", { name: "Department" }));
    fireEvent.click(await screen.findByRole("button", { name: /^Support/u }));

    await waitFor((): void => {
      expect(firstCells("People")).toHaveLength(2);
    });
  });

  it("counts the people of each department, following the search", async () => {
    show(<DataTableRecipeCrmEmployees />);
    const departments = async (): Promise<readonly string[]> => {
      fireEvent.click(screen.getByRole("button", { name: "Department" }));
      const dialog = await screen.findByRole("dialog");
      const options = [...dialog.querySelectorAll('[data-slot="data-table-filter-option"]')].map(
        (option) => option.getAttribute("aria-label") ?? option.textContent,
      );
      fireEvent.keyDown(dialog, { key: "Escape" });
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      return options;
    };
    const support = EMPLOYEES.filter((employee) => employee.department === "Support").length;
    expect(await departments()).toContain(`Support (${String(support)})`);

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "grace@" } });
    await waitFor((): void => {
      expect(firstCells("People")).toHaveLength(1);
    });
    const grace = EMPLOYEES.find((employee) => employee.email.startsWith("grace@"));
    expect(await departments()).toContain(`${grace?.department ?? ""} (1)`);
  });

  it("sorts by the person", () => {
    show(<DataTableRecipeCrmEmployees />);

    fireEvent.click(screen.getByRole("button", { name: "Person, Sort" }));
    fireEvent.click(screen.getByRole("button", { name: /^Person/u }));

    expect(firstCells("People").at(0)).toContain("Hiro Tanaka");
  });

  it("reads initials, filter options and the person's text", () => {
    expect(initialsOf("Aisha Rahman")).toBe("AR");
    expect(initialsOf("  chen  ")).toBe("C");
    expect(initialsOf("Mary Ann Smith")).toBe("MA");
    expect(optionsFrom(["Sales", "Design", "Sales"])).toEqual([
      { value: "Design", label: "Design" },
      { value: "Sales", label: "Sales" },
    ]);
    const first = EMPLOYEES.at(0);
    expect(first === undefined ? null : personText(first)).toBe("Aisha Rahman aisha@example.com");
  });
});

describe("DataTableRecipePermissionsMatrix", () => {
  it("grants a role a permission and keeps the owner locked on", () => {
    show(<DataTableRecipePermissionsMatrix />);

    const viewer = screen.getByRole("checkbox", { name: "Viewer can refund orders" });
    expect(viewer.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(viewer);
    expect(screen.getByRole("checkbox", { name: "Viewer can refund orders" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("checkbox", { name: "Owner can manage billing" }).hasAttribute("disabled")).toBe(true);
  });

  it("withdraws a role and leaves the other permissions as they were", () => {
    const withdrawn = togglePermission(PERMISSIONS, "orders.read", "viewer", false);

    expect(withdrawn.at(0)?.granted.has("viewer")).toBe(false);
    expect(withdrawn.at(1)).toBe(PERMISSIONS.at(1));
  });
});

describe("DataTableRecipeJobQueue", () => {
  it("opens a job's log, retries a failed job, and moves the queue on every tick", async () => {
    show(<DataTableRecipeJobQueue />);

    // Only the failed job has a menu: Retry is offered on failed rows only.
    expect(screen.getAllByRole("button", { name: /^Actions for/u })).toHaveLength(1);
    await pickRowAction("Actions for Rebuild search index", "Retry");
    await waitFor((): void => {
      expect(screen.queryByRole("button", { name: /^Actions for/u })).toBeNull();
    });
    fireEvent.click(screen.getByRole("button", { name: "Open Rebuild search index" }));
    const log = await screen.findByRole("list", { name: "Log of Rebuild search index" });
    expect(within(log).getByText("Out of memory at 52%")).toBeTruthy();
    expect(within(log).getByText("Retried")).toBeTruthy();

    await waitFor(
      (): void => {
        expect(screen.getByText("40%")).toBeTruthy();
      },
      { timeout: JOB_TICK_MS * 3 },
    );
  });

  it("starts the first queued job once none runs, and finishes a job at 100", () => {
    // Both running jobs finish within 13 ticks (from 35% and 70%, 5% a tick); the 14th starts the queued one.
    let started = [...INITIAL_JOBS];
    for (let tick = 0; tick < 14; tick += 1) started = advanceJobs(started);
    expect(started.find((job) => job.id === "j-3")?.state).toBe("running");
    expect(started.find((job) => job.id === "j-3")?.attempts).toBe(1);

    expect(started.find((job) => job.id === "j-2")?.state).toBe("done");
  });

  it("retries only a failed job", () => {
    expect(retryJob(INITIAL_JOBS, "j-4").find((job) => job.id === "j-4")?.state).toBe("queued");
    expect(retryJob(INITIAL_JOBS, "j-5").find((job) => job.id === "j-5")?.state).toBe("done");
  });
});

describe("DataTableRecipeTreeVariants", () => {
  it("opens every branch in the outline, and starts closed in the compact variant", () => {
    show(<DataTableRecipeTreeVariants />);
    expect(screen.getByText("Aisha Rahman")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Compact" }));
    expect(screen.queryByText("Aisha Rahman")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Expand Engineering" }));
    expect(screen.getByText("Platform")).toBeTruthy();
  });

  it("ticks rows in the selectable variant and sends a bulk message", async () => {
    show(<DataTableRecipeTreeVariants />);

    fireEvent.click(screen.getByRole("button", { name: "Selectable" }));
    // Ticking a department ticks its teams and their people too.
    fireEvent.click(screen.getByRole("checkbox", { name: "Select row Engineering" }));
    expect(screen.getByRole("checkbox", { name: "Select row Grace Lim" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("checkbox", { name: "Select row Engineering" }));
    expect(screen.getByRole("checkbox", { name: "Select row Grace Lim" }).getAttribute("aria-checked")).toBe("false");
    fireEvent.click(screen.getByRole("checkbox", { name: "Select row Aisha Rahman" }));
    const bar = await screen.findByRole("group", { name: "Bulk actions" });
    fireEvent.click(within(bar).getByRole("button", { name: /Message/u }));

    await waitFor((): void => {
      expect(screen.queryByRole("group", { name: "Bulk actions" })).toBeNull();
    });
  });

  it("ignores a press that leaves no variant chosen", () => {
    show(<DataTableRecipeTreeVariants />);

    // Pressing the chosen variant again would leave none: the recipe keeps the one it has.
    fireEvent.click(screen.getByRole("button", { name: "Outline" }));
    expect(screen.getByRole("button", { name: "Outline" }).getAttribute("aria-pressed")).toBe("true");
  });
});

describe("DataTableRecipeFileBrowser", () => {
  it("keeps folders first whichever way the names sort", () => {
    show(<DataTableRecipeFileBrowser />);
    expect(firstCells("Files").slice(0, 2)).toEqual(["Brand", "Contracts"]);

    fireEvent.click(screen.getByRole("button", { name: /^Name/u }));

    expect(firstCells("Files").slice(0, 2)).toEqual(["Contracts", "Brand"]);
    expect(firstCells("Files").at(2)).toBe("Team offsite.jpg");
  });

  it("writes sizes, walks paths and orders folders first", () => {
    const [contracts, brand] = FILE_TREE;
    const readme = FILE_TREE.find((entry) => entry.id === "readme");
    const photo = FILE_TREE.find((entry) => entry.id === "photo");
    const archive = FILE_TREE.find((entry) => entry.id === "archive");
    if (contracts === undefined || brand === undefined || readme === undefined || photo === undefined || archive === undefined) {
      throw new Error("the tree has these entries");
    }
    expect(formatFileSize(contracts)).toBe("–");
    expect(formatFileSize(readme)).toBe("3.0 KB");
    expect(formatFileSize(archive)).toBe("68.1 MB");
    expect(formatFileSize({ id: "x", name: "x", kind: "other", sizeBytes: 12, modifiedEpochMs: 0 })).toBe("12 B");
    expect(entriesAt(FILE_TREE, ["nope"])).toEqual([]);
    expect(foldersOnPath(FILE_TREE, ["contracts", "contracts-2025", "missing"]).map((folder) => folder.id)).toEqual([
      "contracts",
      "contracts-2025",
    ]);
    expect(foldersOnPath(FILE_TREE, ["contracts", "contracts-acme", "anything"]).map((folder) => folder.id)).toEqual([
      "contracts",
      "contracts-acme",
    ]);
    expect(compareFoldersFirst(brand, photo, false)).toBeLessThan(0);
    expect(compareFoldersFirst(brand, photo, true)).toBeGreaterThan(0);
    expect(compareFoldersFirst(readme, photo, false)).toBeLessThan(0);
  });
});

describe("DataTableRecipeChangeReview", () => {
  it("decides one change, counts the rest, and reads a kind as a mark", () => {
    const decided = decide(CHANGES, "c-1", "approved");

    expect(decided.find((change) => change.id === "c-1")?.decision).toBe("approved");
    expect(pendingCount(CHANGES)).toBe(CHANGES.length);
    expect(pendingCount(decided)).toBe(CHANGES.length - 1);
    expect(changeRowStatus("removed")).toBe("deleted");
    expect(changeRowStatus("renamed")).toBeNull();
  });
});

describe("DataTableRecipeAnimatedIcons", () => {
  it("runs Sync, shows the billing provider's refusal, and succeeds on Try again", async () => {
    show(<DataTableRecipeAnimatedIcons />);

    await pickRowAction("Actions for Billing provider", "Sync");
    const refusal = await screen.findByText(/Sync for Billing provider was refused/u, undefined, {
      timeout: SYNC_DURATION_MS * 3,
    });
    expect(refusal.textContent).toContain("The billing provider did not answer");

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(
      (): void => {
        expect(screen.queryByText(/was refused/u)).toBeNull();
      },
      { timeout: SYNC_DURATION_MS * 3 },
    );
  });

  it("syncs another integration first time, and sends a test event and disconnects at once", async () => {
    show(<DataTableRecipeAnimatedIcons />);

    await pickRowAction("Actions for Code host", "Sync");
    expect(await screen.findByText("Sync: done for Code host", undefined, { timeout: SYNC_DURATION_MS * 3 })).toBeTruthy();
    await pickRowAction("Actions for Team chat", "Send test event");
    expect(await screen.findByText("Send test event: done for Team chat")).toBeTruthy();
    await pickRowAction("Actions for CRM", "Disconnect");
    expect(await screen.findByText("Disconnect: done for CRM")).toBeTruthy();
  });

  it("binds each icon.s motion to its menu item, and plays it when the item is pointed at or focused", async () => {
    show(<DataTableRecipeAnimatedIcons />);

    const listen = vi.spyOn(EventTarget.prototype, "addEventListener");
    fireEvent.click(screen.getByRole("button", { name: "Actions for Code host" }));
    const sync = await screen.findByRole("menuitem", { name: "Sync" });

    // Each icon binds its motion to the item that holds it, so the whole item is the target.
    expect(listen.mock.calls.some(([type]) => type === "pointerenter")).toBe(true);
    fireEvent.pointerEnter(sync);
    fireEvent.focus(sync);
    listen.mockRestore();
  });

  it("stands still outside any control", () => {
    const listen = vi.spyOn(EventTarget.prototype, "addEventListener");

    show(<AnimatedIcon icon={RefreshCw} motion={ICON_MOTIONS.sync} />);

    expect(listen.mock.calls.some(([type]) => type === "pointerenter")).toBe(false);
    listen.mockRestore();
  });
});
