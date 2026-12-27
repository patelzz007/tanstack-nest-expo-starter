import { Pattern as FileTree } from "@repo/ui/components/examples/c-tree-5";
import { Pattern as Permissions } from "@repo/ui/components/examples/c-tree-7";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("tree examples", () => {
  const treeItem = (name: string): HTMLElement => screen.getByRole("treeitem", { name: new RegExp(name) });

  it("shows files by type as folders open and close", async () => {
    const user = userEvent.setup();
    render(<FileTree />);
    expect(screen.queryByRole("treeitem", { name: /favicon.ico/ })).not.toBeInTheDocument();

    await user.click(treeItem("public"));
    await user.click(treeItem("lib"));
    expect(treeItem("favicon.ico")).toBeInTheDocument();
    expect(treeItem("utils.ts")).toBeInTheDocument();

    await user.click(treeItem("public"));
    expect(screen.queryByRole("treeitem", { name: /favicon.ico/ })).not.toBeInTheDocument();
  });

  it("grants and revokes a permission", async () => {
    const user = userEvent.setup();
    render(<Permissions />);
    const view = within(treeItem("View users")).getByRole("checkbox");
    const create = within(treeItem("Create users")).getByRole("checkbox");
    expect(view).toBeChecked();

    await user.click(view);
    await user.click(create);

    expect(view).not.toBeChecked();
    expect(create).toBeChecked();
    expect(treeItem("View users")).toBeInTheDocument();
  });
});
