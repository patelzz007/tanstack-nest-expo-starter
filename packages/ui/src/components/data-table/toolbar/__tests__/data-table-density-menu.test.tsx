import { type DataTableColumnDef } from "@repo/ui/components/data-table";
import { density } from "@repo/ui/internal/data-grid/features/density/density";
import { DEFAULT_DENSITY_LABELS } from "@repo/ui/internal/data-grid/features/density/density-labels";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { ServedDataTable } from "../../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../../test/server-render";

interface Person {
  readonly id: string;
  readonly name: string;
}

const people: readonly Person[] = [
  { id: "1", name: "Aisha" },
  { id: "2", name: "Bala" },
];
const columns: readonly DataTableColumnDef<Person>[] = [{ accessorKey: "name", header: "Name" }];
const idOf = (person: Person): string => person.id;

/** The announcer's text. */
function announced(container: HTMLElement): string {
  return container.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

/** The density the table root shows. */
function shown(container: HTMLElement): string | undefined {
  return container.querySelector<HTMLElement>('[data-slot="data-table-root"]')?.dataset.density;
}

describe("DataTable density menu", () => {
  it("lists the three densities with the current one checked, and sets another with an announcement", async () => {
    const user = userEvent.setup();
    const onDensityChange = vi.fn();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[density()]}
        onDensityChange={onDensityChange}
      />,
    );
    expect(shown(container)).toBe("default");
    await user.click(screen.getByRole("button", { name: "Density" }));
    const menu = await screen.findByRole("menu");
    const options = within(menu).getAllByRole("menuitemradio");
    expect(options.map((option) => option.textContent)).toEqual(["Compact", "Default", "Spacious"]);
    expect(within(menu).getByRole("menuitemradio", { name: "Default" })).toHaveAttribute("aria-checked", "true");
    await user.click(within(menu).getByRole("menuitemradio", { name: "Compact" }));
    expect(shown(container)).toBe("compact");
    expect(onDensityChange).toHaveBeenLastCalledWith("compact", { slice: "density", source: "user" });
    expect(announced(container)).toBe("Row density set to Compact");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  });

  it("is operated from the keyboard, and choosing the current density changes nothing", async () => {
    const user = userEvent.setup();
    const onDensityChange = vi.fn();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[density()]}
        onDensityChange={onDensityChange}
        initialState={{ density: "spacious" }}
      />,
    );
    await user.tab();
    expect(screen.getByRole("button", { name: "Density" })).toHaveFocus();
    await user.keyboard("{Enter}");
    const menu = await screen.findByRole("menu");
    expect(within(menu).getByRole("menuitemradio", { name: "Spacious" })).toHaveAttribute("aria-checked", "true");
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{End}");
    await user.keyboard("{Enter}");
    expect(onDensityChange).not.toHaveBeenCalled();
    expect(announced(container)).toBe("");
    await user.click(screen.getByRole("button", { name: "Density" }));
    await screen.findByRole("menu");
    await user.keyboard("{ArrowDown}{Home}{Enter}");
    expect(shown(container)).toBe("compact");
    await waitFor(() => expect(screen.getByRole("button", { name: "Density" })).toHaveFocus());
  });

  it("takes its copy from its options, with English by default", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[
          density({
            labels: {
              trigger: "Dichte",
              names: { compact: "Kompakt", default: "Normal", spacious: "Weit" },
              changed: (name: string) => `Dichte: ${name}`,
            },
          }),
        ]}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Dichte" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "Weit" }));
    expect(announced(container)).toBe("Dichte: Weit");
    expect(DEFAULT_DENSITY_LABELS.changed("Default")).toBe("Row density set to Default");
  });

  it("passes axe with its menu open and renders on the server with the same markup", async () => {
    const user = userEvent.setup();
    const element = (
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[density()]}
        initialState={{ density: "compact" }}
      />
    );
    const { container, unmount } = render(element);
    await user.click(screen.getByRole("button", { name: "Density" }));
    await screen.findByRole("menu");
    expect(await accessibilityViolations(document.body)).toEqual([]);
    expect(await accessibilityViolations(container)).toEqual([]);
    unmount();
    const hydrated = await hydrateFromServer(element);
    expect(hydrated.html).toContain('data-density="compact"');
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});
