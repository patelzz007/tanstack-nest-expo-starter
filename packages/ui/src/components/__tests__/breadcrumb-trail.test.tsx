import type { BreadcrumbItem } from "@repo/ui/components/breadcrumb-context";
import { BreadcrumbTrail } from "@repo/ui/components/breadcrumb-trail";
import { DEFAULT_BREADCRUMB_TRAIL_LABELS, type BreadcrumbTrailLabels } from "@repo/ui/lib/navigation/labels";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { FileText, Home } from "lucide-react";
import * as React from "react";

import { accessibilityViolations } from "../../../test/axe";

const ITEMS: readonly BreadcrumbItem[] = [
  { label: "Home", href: "/", icon: Home },
  { label: "Rewards", icon: FileText },
];

/** Three crumbs — collapsed behind the "more" popover when `maxItems` is 2. */
const COLLAPSIBLE_ITEMS: readonly BreadcrumbItem[] = [
  { label: "Home", href: "/", icon: Home },
  { label: "Catalog", href: "/catalog", icon: FileText },
  { label: "Rewards", icon: FileText },
];

/** Stands in for the app's router link — the trail injects the crumb as its children. */
function TrailLink({ children, ...props }: React.ComponentProps<"a">): React.JSX.Element {
  return <a {...props}>{children}</a>;
}

function renderPlainLink(item: BreadcrumbItem): React.ReactElement {
  return <a href={item.href}>{item.label}</a>;
}

function renderLink(item: BreadcrumbItem): React.ReactElement {
  return <TrailLink href={item.href} />;
}

/** A per-usage override of three strings; the rest stay English. */
const FRENCH_LABELS: Partial<BreadcrumbTrailLabels> = {
  errorMessage: "Fil d'Ariane indisponible",
  retry: "Réessayer",
  copyLink: "Copier le lien",
};

describe("BreadcrumbTrail", () => {
  it("names the landmark and the copy action with English defaults", (): void => {
    render(<BreadcrumbTrail items={ITEMS} status="ready" renderLink={renderLink} />);
    expect(screen.getByRole("navigation", { name: "breadcrumb" })).toBeTruthy();
    expect(screen.getByRole("button", { name: DEFAULT_BREADCRUMB_TRAIL_LABELS.copyLink })).toBeTruthy();
  });

  it("renders translated copy for the error state and its retry action", (): void => {
    const onRetry = vi.fn();
    render(<BreadcrumbTrail items={ITEMS} status="error" renderLink={renderLink} labels={FRENCH_LABELS} onRetry={onRetry} />);

    expect(screen.getByText("Fil d'Ariane indisponible")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("lets errorMessage override the labels' message", (): void => {
    render(<BreadcrumbTrail items={ITEMS} status="error" renderLink={renderLink} labels={FRENCH_LABELS} errorMessage="Custom" />);
    expect(screen.getByText("Custom")).toBeTruthy();
  });

  it("accepts a landmark name and forwards its ref to the nav", (): void => {
    const ref = React.createRef<HTMLElement>();
    render(
      <BreadcrumbTrail
        ref={ref}
        ariaLabel="Fil d'Ariane"
        items={ITEMS}
        status="ready"
        renderLink={renderLink}
        labels={FRENCH_LABELS}
      />,
    );

    expect(ref.current?.tagName).toBe("NAV");
    expect(ref.current?.getAttribute("aria-label")).toBe("Fil d'Ariane");
    expect(screen.getByRole("button", { name: "Copier le lien" })).toBeTruthy();
  });

  it("keeps the default strings that a partial labels prop leaves out", (): void => {
    render(
      <BreadcrumbTrail items={COLLAPSIBLE_ITEMS} status="ready" maxItems={2} renderLink={renderLink} labels={FRENCH_LABELS} />,
    );
    expect(screen.getByRole("button", { name: "Copier le lien" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: DEFAULT_BREADCRUMB_TRAIL_LABELS.moreBreadcrumbsAriaLabel }).getAttribute("title"),
    ).toBe(DEFAULT_BREADCRUMB_TRAIL_LABELS.showAllBreadcrumbsTitle);
  });

  it("falls back to the default error message when no errorMessage is passed", (): void => {
    render(<BreadcrumbTrail items={ITEMS} status="error" renderLink={renderLink} />);
    expect(screen.getByText(DEFAULT_BREADCRUMB_TRAIL_LABELS.errorMessage)).toBeTruthy();
  });

  it("keeps a proper list: every crumb, the collapsed ones and the copy action are the list's own items", async () => {
    const { container } = render(
      <BreadcrumbTrail items={COLLAPSIBLE_ITEMS} status="ready" maxItems={2} renderLink={renderLink} />,
    );
    const list = container.querySelector("ol");
    expect(list).not.toBeNull();
    expect([...(list?.children ?? [])].map((child) => child.tagName)).toStrictEqual(
      Array.from({ length: list?.children.length ?? 0 }, () => "LI"),
    );
    await expect(accessibilityViolations(container)).resolves.toStrictEqual([]);
  });
});

const LINKED_ITEMS: readonly BreadcrumbItem[] = [
  { label: "Home", href: "/", icon: Home },
  { label: "Rewards", href: "/rewards", icon: FileText },
];

/** Four crumbs, the second without a link, collapsed when `maxItems` is 2. */
const LONG_ITEMS: readonly BreadcrumbItem[] = [
  { label: "Home", href: "/", icon: Home },
  { label: "Unlinked", icon: FileText },
  { label: "Catalog", href: "/catalog", icon: FileText },
  { label: "Rewards", icon: FileText },
];

const NO_ITEMS: readonly BreadcrumbItem[] = [];

let writes: ((text: string) => Promise<void>)[] = [];

function writeText(text: string): Promise<void> {
  const next = writes.shift();
  return next === undefined ? Promise.resolve() : next(text);
}

function succeed(): Promise<void> {
  return Promise.resolve();
}

function refuse(): Promise<void> {
  return Promise.reject(new Error("denied"));
}

beforeEach((): void => {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  writes = [];
});

afterEach((): void => {
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, "clipboard");
});

async function flush(): Promise<void> {
  await act(async (): Promise<void> => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

function copyButton(): HTMLElement {
  return screen.getByRole("button", { name: DEFAULT_BREADCRUMB_TRAIL_LABELS.copyLink });
}

describe("BreadcrumbTrail states", () => {
  it("shows a skeleton while loading, an error without a retry, and nothing for an empty trail", () => {
    const { rerender, container } = render(<BreadcrumbTrail items={NO_ITEMS} status="loading" renderLink={renderPlainLink} />);
    expect(container.querySelector("nav")).not.toBeNull();

    rerender(<BreadcrumbTrail items={NO_ITEMS} status="error" renderLink={renderPlainLink} />);
    expect(screen.queryByRole("button", { name: DEFAULT_BREADCRUMB_TRAIL_LABELS.retry })).toBeNull();

    rerender(<BreadcrumbTrail items={NO_ITEMS} status="ready" renderLink={renderPlainLink} />);
    expect(container.querySelector("nav")).toBeNull();
  });

  it("draws a linked trail with an unlinked crumb in its middle", () => {
    const trail: readonly BreadcrumbItem[] = [
      { label: "Home", href: "/", icon: Home },
      { label: "Section", icon: FileText },
      { label: "Rewards", href: "/rewards", icon: FileText },
    ];
    render(<BreadcrumbTrail items={trail} status="ready" renderLink={renderPlainLink} />);

    expect(screen.getByText("Section").closest("a")).toBeNull();
    expect(screen.getByRole("link", { name: "Home" }).getAttribute("href")).toBe("/");
  });

  it("lists a hidden crumb without a link as plain text in the popover", () => {
    render(<BreadcrumbTrail items={LONG_ITEMS} status="ready" maxItems={2} renderLink={renderPlainLink} />);

    fireEvent.click(screen.getByRole("button", { name: DEFAULT_BREADCRUMB_TRAIL_LABELS.moreBreadcrumbsAriaLabel }));

    expect(screen.getByText("Unlinked")).toBeTruthy();
    expect(screen.getByText("Catalog")).toBeTruthy();
  });

  it("copies the link, falls back to the page title, reports a failure and clears its feedback", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const onCopy = vi.fn<(ok: boolean) => void>();
    const { unmount } = render(
      <BreadcrumbTrail items={LINKED_ITEMS} status="ready" renderLink={renderPlainLink} onCopy={onCopy} />,
    );

    writes = [succeed];
    fireEvent.click(copyButton());
    await flush();
    expect(screen.getByText(DEFAULT_BREADCRUMB_TRAIL_LABELS.linkCopied)).toBeTruthy();

    writes = [refuse, succeed];
    fireEvent.click(copyButton());
    await flush();

    writes = [refuse, refuse];
    fireEvent.click(copyButton());
    await flush();
    expect(screen.getByText(DEFAULT_BREADCRUMB_TRAIL_LABELS.copyFailed)).toBeTruthy();
    expect(copyButton().getAttribute("title")).toBe(DEFAULT_BREADCRUMB_TRAIL_LABELS.copyLinkFailedTitle);

    act((): void => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.queryByText(DEFAULT_BREADCRUMB_TRAIL_LABELS.copyFailed)).toBeNull();

    fireEvent.click(copyButton());
    await flush();
    unmount();

    expect(onCopy.mock.calls).toEqual([[true], [true], [false], [true]]);
  });
});
