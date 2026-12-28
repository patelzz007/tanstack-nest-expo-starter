import {
  CollectionEmptyAction,
  CollectionItemLabel,
  CollectionLoading,
  CollectionOverflowPill,
  useCappedChildren,
  type CappedChild,
} from "@repo/ui/components/collection-shared";
import { fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";

describe("collection-shared parts", () => {
  it("CollectionOverflowPill forwards its ref and renders nothing when no chip is hidden", (): void => {
    const ref = React.createRef<HTMLSpanElement>();
    const { rerender } = render(<CollectionOverflowPill ref={ref} slot="chips-overflow" label="More" hiddenCount={2} />);
    expect(ref.current?.dataset.slot).toBe("chips-overflow");
    expect(ref.current?.textContent).toBe("+2");
    expect(ref.current?.className).toContain("h-5.5");

    rerender(<CollectionOverflowPill ref={ref} slot="chips-overflow" label="More" hiddenCount={0} />);
    expect(ref.current).toBeNull();
  });

  it("CollectionLoading forwards its ref to the status row", (): void => {
    const ref = React.createRef<HTMLDivElement>();
    render(<CollectionLoading ref={ref} slot="list-loading" label="Fetching…" />);
    expect(ref.current?.getAttribute("role")).toBe("status");
    expect(screen.getByText("Fetching…")).toBeTruthy();
  });

  it("CollectionItemLabel forwards its ref with and without a description", (): void => {
    const ref = React.createRef<HTMLSpanElement>();
    const { rerender } = render(<CollectionItemLabel ref={ref}>Label</CollectionItemLabel>);
    expect(ref.current?.textContent).toBe("Label");

    rerender(
      <CollectionItemLabel ref={ref} description="Secondary">
        Label
      </CollectionItemLabel>,
    );
    expect(ref.current?.textContent).toBe("LabelSecondary");
  });

  it("CollectionEmptyAction forwards its ref and fires onAction", (): void => {
    const ref = React.createRef<HTMLElement>();
    const onAction = vi.fn();
    render(<CollectionEmptyAction ref={ref} slot="empty-action" label="Create" onAction={onAction} />);
    expect(ref.current?.dataset.slot).toBe("empty-action");
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

function isSearch(child: CappedChild): boolean {
  return React.isValidElement(child) && child.type === "input";
}

function Chips({ max, keep }: { readonly max?: number; readonly keep?: boolean }): React.JSX.Element {
  const { visibleChildren, hiddenCount } = useCappedChildren(
    [<span key="a">A</span>, <span key="b">B</span>, <input key="search" aria-label="Search" />],
    max,
    keep === true ? isSearch : undefined,
  );
  return (
    <div>
      {visibleChildren}
      <output>{hiddenCount}</output>
    </div>
  );
}

describe("useCappedChildren", () => {
  it("shows every child without a cap", () => {
    render(<Chips />);
    expect(screen.getByRole("status")).toHaveTextContent("0");
    expect(screen.getByRole("textbox", { name: "Search" })).toBeInTheDocument();
  });

  it("hides the chips past the cap", () => {
    render(<Chips max={1} />);
    expect(screen.queryByText("B")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("2");
  });

  it("always keeps an accepted child and never counts it", () => {
    render(<Chips max={1} keep />);
    expect(screen.getByRole("textbox", { name: "Search" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("1");
  });
});
