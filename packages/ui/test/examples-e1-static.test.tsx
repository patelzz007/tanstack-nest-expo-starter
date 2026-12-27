import { screen } from "@testing-library/react";

import { setup } from "./examples-e1.fixtures";

const content = (cases: [string, string[]][]): void => {
  it.each(cases)("%s shows its content", (name, texts) => {
    const { container } = setup(name);
    for (const text of texts) expect(container).toHaveTextContent(text);
  });
};

describe("timeline examples", () => {
  content([
    ["c-timeline-1", ["March 2024", "Project Initialized", "April 2024"]],
    ["c-timeline-2", ["AI Engine Integration", "Collaborative Editing"]],
    ["c-timeline-3", ["Order Placed", "Payment Confirmed", "Shipped"]],
    ["c-timeline-4", ["Forked Repository", "Pull Request Submitted"]],
    ["c-timeline-5", ["Seed Funding", "Product MVP", "First Client"]],
    ["c-timeline-7", ["Completed", "Initiated"]],
    ["c-timeline-8", ["Planning", "Design", "Development"]],
    ["c-timeline-9", ["Kickoff", "Discovery", "Implementation"]],
    ["c-timeline-10", ["Production Deploy", "Staging Deploy", "Preview Deploy"]],
    ["c-timeline-11", ["Alex Johnson", "Sarah Chen", "David Kim"]],
    ["c-timeline-12", ["Initial Release", "Bug Fixes", "Major Update"]],
  ]);

  it("c-timeline-6 folds a step away and back", async () => {
    const { user } = setup("c-timeline-6");
    const [trigger] = screen.getAllByRole("button", { expanded: true });
    if (!trigger) throw new Error("no step");
    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
  });
});

describe("table examples", () => {
  content([
    ["c-table-1", ["A list of your recent invoices.", "Invoice", "Status"]],
    ["c-table-2", ["Invoice", "Status", "Amount"]],
    ["c-table-3", ["Design homepage"]],
    ["c-table-5", ["Item Alpha"]],
    ["c-table-16", ["Sarah Chen", "Lead Product Designer", "Department"]],
    ["c-table-17", ["Droplet Status", "Operational", "Instance Type"]],
  ]);

  it.each([
    ["c-table-6", "Sarah Chen", ["sarah@example.com", "SC", "Admin", "Active"]],
    ["c-table-7", "#3210", ["Olivia Martin", "OM", "$1,999.00", "Paid"]],
    ["c-table-8", "Website Redesign", ["In Progress", "+2", "Mar 15"]],
    ["c-table-9", "Sarah Chen", ["SC", "Deployed", "production"]],
    ["c-table-10", "Vercel Pro", ["Pro", "$20/mo", "Active"]],
    ["c-table-11", "Ergonomic Desk Chair", ["FRN-001", "In Stock", "(124)"]],
    ["c-table-12", "Production API", ["sk_live_", "read", "write", "Active"]],
    ["c-table-13", "Q4 Financial Report.pdf", ["SC", "Team", "2.4 MB"]],
    ["c-table-14", "ISS-421", ["SC", "Bug"]],
    ["c-table-15", "Sarah Chen", ["SC"]],
  ])("%s fills the row for %s", (name, key, cells) => {
    setup(name);
    const row = screen.getByRole("row", { name: new RegExp(key.replace(".", "\\.")) });
    for (const cell of cells) expect(row).toHaveTextContent(cell);
  });

  it.each([
    ["c-table-4", "Duplicate"],
    ["c-table-11", "Restock"],
  ])("%s offers row actions", async (name, action) => {
    const { user } = setup(name);
    const [open] = screen.getAllByRole("button", { name: "Open menu" });
    if (!open) throw new Error("no menu");
    await user.click(open);
    expect(await screen.findByRole("menuitem", { name: action })).toBeInTheDocument();
  });
});
