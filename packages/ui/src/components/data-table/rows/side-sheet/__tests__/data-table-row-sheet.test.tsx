import { type DataTableColumnDef } from "@repo/ui/components/data-table";
import { sideSheet } from "@repo/ui/internal/data-grid/features/side-sheet/side-sheet";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../../test/axe";
import { ServedDataTable } from "../../../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../../../test/server-render";

interface Contact {
  readonly id: string;
  readonly name: string;
  readonly email: string;
}

const contacts: readonly Contact[] = [
  { id: "c1", name: "Chen", email: "chen@example.com" },
  { id: "c2", name: "Aisha", email: "aisha@example.com" },
];
const columns: readonly DataTableColumnDef<Contact>[] = [
  { accessorKey: "name", header: "Name" },
  { accessorKey: "email", header: "Email" },
];
/** A contact's id. */
const idOf = (contact: Contact): string => contact.id;

/** The feature with a sheet showing the contact's email and a button that closes it. */
const sheet = sideSheet({
  render: (row, close) => (
    <div>
      <p>{row.getValue<string>("email")}</p>
      <button type="button" onClick={close}>
        Done
      </button>
    </div>
  ),
});

describe("DataTable side sheet", () => {
  it("opens one row in a named sheet from its button, and puts focus back on the button on close", async () => {
    const user = userEvent.setup();
    render(<ServedDataTable rows={contacts} columns={columns} getRowId={idOf} aria-label="Contacts" features={[sheet]} />);
    const opener = screen.getByRole("button", { name: "Open Aisha" });
    expect(opener).toHaveAttribute("aria-haspopup", "dialog");
    expect(opener).toHaveAttribute("aria-expanded", "false");
    await user.click(opener);
    const dialog = await screen.findByRole("dialog", { name: "Aisha" });
    expect(dialog).toHaveTextContent("aisha@example.com");
    expect(dialog).toHaveAttribute("data-side", "right");
    expect(opener).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: "Open Chen", hidden: true })).toHaveAttribute("aria-expanded", "false");
    await waitFor(() =>
      expect(dialog).toContainElement(document.activeElement instanceof HTMLElement ? document.activeElement : null),
    );
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it("closes from the consumer's content or the close button, titled and named as the grid says", async () => {
    const user = userEvent.setup();
    const titled = sideSheet({
      render: (_row, close) => (
        <button type="button" onClick={close}>
          Done
        </button>
      ),
      title: (row) => `Contact ${row.getValue<string>("name")}`,
      rowLabel: (row) => `contact ${row.id}`,
      labels: { close: "Shut" },
    });
    render(<ServedDataTable rows={contacts} columns={columns} getRowId={idOf} aria-label="Contacts" features={[titled]} />);
    const opener = screen.getByRole("button", { name: "Open contact c1" });
    await user.click(opener);
    const dialog = await screen.findByRole("dialog", { name: "Contact Chen" });
    await user.click(within(dialog).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(opener).toHaveFocus());
    await user.click(opener);
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Shut" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("slides in from the left in a right-to-left page, and closes when its row is gone", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <div dir="rtl">
        <ServedDataTable rows={contacts} columns={columns} getRowId={idOf} aria-label="Contacts" features={[sheet]} />
      </div>,
    );
    await user.click(screen.getByRole("button", { name: "Open Chen" }));
    expect(await screen.findByRole("dialog", { name: "Chen" })).toHaveAttribute("data-side", "left");
    rerender(
      <div dir="rtl">
        <ServedDataTable rows={contacts.slice(1)} columns={columns} getRowId={idOf} aria-label="Contacts" features={[sheet]} />
      </div>,
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("passes axe open and closed, and hydrates cleanly", async () => {
    const user = userEvent.setup();
    const element = (
      <ServedDataTable rows={contacts} columns={columns} getRowId={idOf} aria-label="Contacts" features={[sheet]} />
    );
    const { container, unmount } = render(element);
    expect(await accessibilityViolations(container)).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Open Chen" }));
    expect(await accessibilityViolations(await screen.findByRole("dialog"))).toEqual([]);
    unmount();
    const hydrated = await hydrateFromServer(element);
    expect(hydrated.html).toContain('aria-label="Open Chen"');
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});
