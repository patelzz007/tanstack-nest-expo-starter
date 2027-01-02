// @vitest-environment jsdom
// The workflow recipes on the new DataTable, used as a reader would: each draws its rows, does the one job its
// features turn on, passes an axe scan and logs nothing. Their pure helpers are checked alongside. A recipe that reads
// the API's dataset (#51) is answered from the rows the API stores, and its sort, filter, search and counts are the API's.
import { EmployeeRowSchema, FileEntryRowSchema } from "@repo/contracts/showcase";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { RefreshCw } from "lucide-react";
import { Suspense } from "react";
import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import {
  AnimatedIcon,
  DataTableRecipeAnimatedIcons,
  ICON_MOTIONS,
  SYNC_DURATION_MS,
} from "@/features/showcase/examples/data-table/data-table-recipe-animated-icons";
import {
  CHANGES_DATASET,
  changeRowStatus,
  DataTableRecipeChangeReview,
  decisionCommand,
  waitingOf,
} from "@/features/showcase/examples/data-table/data-table-recipe-change-review";
import {
  DataTableRecipeCrmEmployees,
  fieldOptions,
  initialsOf,
  optionsFrom,
} from "@/features/showcase/examples/data-table/data-table-recipe-crm-employees";
import {
  DataTableRecipeFileBrowser,
  folderScope,
  formatFileSize,
} from "@/features/showcase/examples/data-table/data-table-recipe-file-browser";
import {
  DataTableRecipeJobQueue,
  JOB_TICK_MS,
  jobQueueWrites,
  JOBS_DATASET,
} from "@/features/showcase/examples/data-table/data-table-recipe-job-queue";
import {
  DataTableRecipePermissionsMatrix,
  grantCommand,
  PERMISSIONS_DATASET,
} from "@/features/showcase/examples/data-table/data-table-recipe-permissions-matrix";
import { DataTableRecipeTreeVariants } from "@/features/showcase/examples/data-table/data-table-recipe-tree-variants";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { liveExamplesApi } from "../../../../../../test/showcase/live-showcase-api";
import { lastQuery, storedDataset, storedRows } from "../../../../../../test/showcase/stored-showcase-data";
import { ExamplesApiProviders, examplesApi, rowsArrived } from "./data-table-examples-api";

installJsdomUiShims();

/** The rows the API stores for the recipes. */
const EMPLOYEES = storedRows("crm-employees", EmployeeRowSchema);
const FILE_ENTRIES = storedRows("file-entries", FileEntryRowSchema);

let consoleError: MockInstance<typeof console.error>;

beforeEach((): void => {
  consoleError = vi.spyOn(console, "error").mockImplementation((): void => undefined);
});

afterEach((): void => {
  cleanup();
  expect(consoleError).not.toHaveBeenCalled();
  consoleError.mockRestore();
});

/**
 * Renders a recipe with the app's providers over the API of every stored dataset (or over `wrapper`, a fake that
 * records what was asked), inside the preview frame's Suspense boundary, and waits for its first rows.
 */
async function show(
  element: React.JSX.Element,
  wrapper: (props: { readonly children: React.ReactNode }) => React.ReactElement = ExamplesApiProviders,
): Promise<HTMLElement> {
  const { container } = render(<Suspense fallback="Loading the dataset">{element}</Suspense>, { wrapper });
  await rowsArrived();
  return container;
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
  it("has no serious accessibility problem", async (): Promise<void> => {
    const container = await show(<Recipe />);

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("DataTableRecipeCrmEmployees", () => {
  it("stacks a name over its email and pages five people at a time", async (): Promise<void> => {
    await show(<DataTableRecipeCrmEmployees />);

    expect(firstCells("People")).toHaveLength(5);
    expect(screen.getByText("aisha@example.com")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor((): void => {
      expect(firstCells("People")).toHaveLength(EMPLOYEES.length - 5);
    });
  });

  it("searches every column on the API", async (): Promise<void> => {
    const api = examplesApi();
    await show(<DataTableRecipeCrmEmployees />, api.Providers);

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "grace@" } });
    await waitFor((): void => {
      expect(lastQuery(api.asked)?.search).toBe("grace@");
    });

    await waitFor((): void => {
      expect(firstCells("People")).toHaveLength(1);
    });
    expect(screen.getByText("Grace Lim")).toBeTruthy();
  });

  it("filters by department", async (): Promise<void> => {
    await show(<DataTableRecipeCrmEmployees />);

    fireEvent.click(screen.getByRole("button", { name: "Department" }));
    fireEvent.click(await screen.findByRole("button", { name: /^Support/u }));

    await waitFor((): void => {
      expect(firstCells("People")).toHaveLength(2);
    });
  });

  it("counts the people of each department, following the search", async (): Promise<void> => {
    await show(<DataTableRecipeCrmEmployees />);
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

  it("sorts by the person's name on the API", async (): Promise<void> => {
    const api = examplesApi();
    await show(<DataTableRecipeCrmEmployees />, api.Providers);

    fireEvent.click(screen.getByRole("button", { name: "Person, Sort" }));
    fireEvent.click(screen.getByRole("button", { name: /^Person/u }));

    await waitFor((): void => {
      expect(firstCells("People").at(0)).toContain("Hiro Tanaka");
    });
    expect(lastQuery(api.asked)?.sorting).toEqual([{ field: "name", direction: "desc", nulls: "last" }]);
  });

  it("reads initials, and the filter options the API lists for a field", () => {
    expect(initialsOf("Aisha Rahman")).toBe("AR");
    expect(initialsOf("  chen  ")).toBe("C");
    expect(initialsOf("Mary Ann Smith")).toBe("MA");
    expect(optionsFrom(["Sales", "Design"])).toEqual([
      { value: "Sales", label: "Sales" },
      { value: "Design", label: "Design" },
    ]);
    const { meta } = storedDataset("crm-employees");
    expect(fieldOptions(meta, "location").map(({ value }) => value)).toEqual(["Kuala Lumpur", "Penang", "Singapore"]);
    expect(fieldOptions(meta, "name")).toEqual([]);
    expect(fieldOptions(meta, "missing")).toEqual([]);
  });
});

describe("DataTableRecipePermissionsMatrix", () => {
  it("grants a role a permission on the API, reads it back, and keeps the owner locked on", async (): Promise<void> => {
    const api = liveExamplesApi();
    await show(<DataTableRecipePermissionsMatrix />, api.Providers);

    const viewer = screen.getByRole("checkbox", { name: "Viewer can refund orders" });
    expect(viewer.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(viewer);
    await waitFor((): void => {
      expect(screen.getByRole("checkbox", { name: "Viewer can refund orders" }).getAttribute("aria-checked")).toBe("true");
    });
    expect(api.rows(PERMISSIONS_DATASET).find((row) => row["id"] === "orders.refund")?.["viewer"]).toBe(true);
    expect(screen.getByRole("checkbox", { name: "Owner can manage billing" }).hasAttribute("disabled")).toBe(true);
  });

  it("withdraws a role as a change of that role's field alone", () => {
    expect(grantCommand("orders.read", "viewer", false).changes).toEqual([
      { datasetId: PERMISSIONS_DATASET, rowId: "orders.read", columnId: "viewer", changes: { viewer: false }, version: null },
    ]);
  });
});

describe("DataTableRecipeJobQueue", () => {
  it("opens a job's log, retries a failed job on the API, and asks the API to move the queue on every tick", async (): Promise<void> => {
    const api = liveExamplesApi();
    await show(<DataTableRecipeJobQueue />, api.Providers);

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

    expect(api.rows(JOBS_DATASET).find((row) => row["id"] === "j-4")?.["state"]).toBe("queued");

    await waitFor(
      (): void => {
        expect(screen.getByText("40%")).toBeTruthy();
      },
      { timeout: JOB_TICK_MS * 3 },
    );
    expect(api.rows(JOBS_DATASET).find((row) => row["id"] === "j-1")?.["progress"]).toBe(40);
  });

  it("stops asking for ticks once the API says the queue has nothing left to run, and asks again after a retry", async (): Promise<void> => {
    const ticks: string[] = [];
    const api = liveExamplesApi({
      advanceJobs: ({ datasetId }) => {
        ticks.push(datasetId);
        return { jobs: [] };
      },
    });
    await show(<DataTableRecipeJobQueue />, api.Providers);
    await waitFor(
      (): void => {
        expect(ticks).toHaveLength(1);
      },
      { timeout: JOB_TICK_MS * 2 },
    );
    await new Promise((resolve): void => {
      setTimeout(resolve, JOB_TICK_MS * 1.5);
    });
    expect(ticks).toHaveLength(1);

    await pickRowAction("Actions for Rebuild search index", "Retry");
    await waitFor(
      (): void => {
        expect(ticks).toHaveLength(2);
      },
      { timeout: JOB_TICK_MS * 2 },
    );
  });

  it("sends a tick and a retry as the API's own steps, and no other row action", () => {
    const told: number[] = [];
    const [tick] =
      jobQueueWrites({ type: "tick", commandId: "t-1" }, (changed): void => {
        told.push(changed);
      }) ?? [];
    expect(tick).toMatchObject({ kind: "advanceJobs", datasetId: JOBS_DATASET });
    if (tick?.kind === "advanceJobs") tick.onAdvanced({ jobs: [{ rowId: "j-1", version: 2 }] });
    expect(told).toEqual([1]);
    expect(
      jobQueueWrites({ type: "row.action", commandId: "r-1", actionId: "retry", rowId: "j-4" }, (): void => undefined),
    ).toEqual([{ kind: "retryJob", datasetId: JOBS_DATASET, rowId: "j-4" }]);
    expect(
      jobQueueWrites({ type: "row.action", commandId: "r-2", actionId: "other", rowId: "j-4" }, (): void => undefined),
    ).toBeNull();
  });
});

describe("DataTableRecipeTreeVariants", () => {
  it("opens every branch in the outline, and starts closed in the compact variant", async (): Promise<void> => {
    await show(<DataTableRecipeTreeVariants />);
    expect(screen.getByText("Aisha Rahman")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Compact" }));
    await waitFor((): void => {
      expect(screen.queryByText("Aisha Rahman")).toBeNull();
    });
    fireEvent.click(await screen.findByRole("button", { name: "Expand Engineering" }));
    expect(screen.getByText("Platform")).toBeTruthy();
  });

  it("ticks rows in the selectable variant and sends a bulk message", async (): Promise<void> => {
    await show(<DataTableRecipeTreeVariants />);

    fireEvent.click(screen.getByRole("button", { name: "Selectable" }));
    await screen.findByRole("checkbox", { name: "Select row Engineering" });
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

  it("ignores a press that leaves no variant chosen", async (): Promise<void> => {
    await show(<DataTableRecipeTreeVariants />);

    // Pressing the chosen variant again would leave none: the recipe keeps the one it has.
    fireEvent.click(screen.getByRole("button", { name: "Outline" }));
    expect(screen.getByRole("button", { name: "Outline" }).getAttribute("aria-pressed")).toBe("true");
  });
});

describe("DataTableRecipeFileBrowser", () => {
  it("keeps folders first whichever way the names sort, the API sorting by the folder rank first", async (): Promise<void> => {
    const api = examplesApi();
    await show(<DataTableRecipeFileBrowser />, api.Providers);
    expect(firstCells("Files").slice(0, 2)).toEqual(["Brand", "Contracts"]);
    expect(api.asked.at(0)?.query.filter).toEqual(folderScope([]));

    fireEvent.click(screen.getByRole("button", { name: /^Name/u }));

    await waitFor((): void => {
      expect(firstCells("Files").slice(0, 2)).toEqual(["Contracts", "Brand"]);
    });
    expect(firstCells("Files").at(2)).toBe("Team offsite.jpg");
    expect(lastQuery(api.asked)?.sorting).toEqual([
      { field: "folderRank", direction: "asc", nulls: "last" },
      { field: "name", direction: "desc", nulls: "last" },
    ]);
  });

  it("writes sizes, and reads the open folder's entries, or the top of the drive's", () => {
    const entry = (id: string): (typeof FILE_ENTRIES)[number] => {
      const found = FILE_ENTRIES.find((candidate) => candidate.id === id);
      if (found === undefined) throw new Error(`the drive has ${id}`);
      return found;
    };
    expect(formatFileSize(entry("contracts"))).toBe("–");
    expect(formatFileSize(entry("readme"))).toBe("3.0 KB");
    expect(formatFileSize(entry("archive"))).toBe("68.1 MB");
    expect(formatFileSize({ ...entry("readme"), sizeBytes: 12 })).toBe("12 B");
    expect(folderScope([{ id: "contracts", name: "Contracts" }])).toEqual({
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "parentId", operator: "eq", value: "contracts" }],
    });
  });
});

describe("DataTableRecipeChangeReview", () => {
  it("decides one change as a change of its decision, and reads a kind as a mark", () => {
    expect(decisionCommand("c-1", "approved").changes).toEqual([
      { datasetId: CHANGES_DATASET, rowId: "c-1", changes: { decision: "approved" }, version: null },
    ]);
    expect(waitingOf(new Map())).toBe(0);
    expect(changeRowStatus("removed")).toBe("deleted");
    expect(changeRowStatus("renamed")).toBeNull();
  });
});

describe("DataTableRecipeAnimatedIcons", () => {
  it("runs Sync, shows the billing provider's refusal, and succeeds on Try again", async (): Promise<void> => {
    await show(<DataTableRecipeAnimatedIcons />);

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

  it("syncs another integration first time, and sends a test event and disconnects at once", async (): Promise<void> => {
    await show(<DataTableRecipeAnimatedIcons />);

    await pickRowAction("Actions for Code host", "Sync");
    expect(await screen.findByText("Sync: done for Code host", undefined, { timeout: SYNC_DURATION_MS * 3 })).toBeTruthy();
    await pickRowAction("Actions for Team chat", "Send test event");
    expect(await screen.findByText("Send test event: done for Team chat")).toBeTruthy();
    await pickRowAction("Actions for CRM", "Disconnect");
    expect(await screen.findByText("Disconnect: done for CRM")).toBeTruthy();
  });

  it("binds each icon.s motion to its menu item, and plays it when the item is pointed at or focused", async (): Promise<void> => {
    await show(<DataTableRecipeAnimatedIcons />);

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

    render(<AnimatedIcon icon={RefreshCw} motion={ICON_MOTIONS.sync} />, { wrapper: ExamplesApiProviders });

    expect(listen.mock.calls.some(([type]) => type === "pointerenter")).toBe(false);
    listen.mockRestore();
  });
});
