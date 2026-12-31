import { cleanup, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { ExampleCard } from "../../src/features/showcase/components/example-card";
import { familyNames, getExamples, groupFamilies, pickComponent } from "../../src/features/showcase/plain-examples";

/** A stand-in demo, told apart by its text. */
const Demo = (): ReactElement => <p>demo</p>;
const Other = (): ReactElement => <p>other</p>;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("example catalogue", () => {
  it("groups the files into sorted families", () => {
    expect(familyNames).toEqual(familyNames.toSorted());
    expect(familyNames).toContain("data-grid");
  });

  it("orders a family by file number, not by text", () => {
    const numbers = getExamples("data-grid").map((example) => Number(example.name.split("-").at(-1)));

    expect(numbers.length).toBeGreaterThan(9);
    expect(numbers).toEqual(numbers.toSorted((a, b) => a - b));
  });

  it("has nothing for an unknown family", () => {
    expect(getExamples("no-such-family")).toEqual([]);
  });

  it("renders every example of the last family", async () => {
    const examples = getExamples(familyNames.at(-1) ?? "");

    render(examples.map((example) => <ExampleCard key={example.name} {...example} />));
    await vi.waitFor(() => expect(screen.queryByRole("status", { name: "Loading" })).toBeNull(), { timeout: 30_000 });

    expect(examples.length).toBeGreaterThan(0);
    expect(screen.queryByText(/Failed to render/)).toBeNull();
  }, 60_000);

  it("loads an example on demand", async () => {
    const example = getExamples("data-grid").at(0);
    if (!example) throw new Error("data-grid has no examples");

    const { container } = render(<ExampleCard {...example} />);
    await vi.waitFor(() => expect(screen.queryByRole("status")).toBeNull(), { timeout: 10_000 });

    expect(screen.getByRole("heading", { name: example.name })).toBeDefined();
    expect(container.querySelector("section > div")?.childElementCount).toBeGreaterThan(0);
    expect(screen.queryByText(/Failed to render/)).toBeNull();
  });
});

describe("groupFamilies", () => {
  const load = async (): Promise<Record<string, object>> => ({ Pattern: Demo });

  it("orders by number and leaves out files that are not named as examples", () => {
    const families = groupFamilies({
      "./c-date-picker-10.tsx": load,
      "./c-date-picker-2.tsx": load,
      "./c-unnumbered.tsx": load,
    });

    expect([...families.keys()]).toEqual(["date-picker"]);
    expect(families.get("date-picker")?.map((example) => example.name)).toEqual(["c-date-picker-2", "c-date-picker-10"]);
  });
});

describe("pickComponent", () => {
  it("prefers the export named Pattern", () => {
    expect(pickComponent({ Other, Pattern: Demo })).toBe(Demo);
  });

  it("falls back to the first capitalised function, skipping helpers and values", () => {
    const helper = (): number => 1;

    expect(pickComponent({ helper, Config: {}, Demo, Other })).toBe(Demo);
  });

  it("renders nothing for a module without a component", () => {
    const Component = pickComponent({ helper: () => 1 });

    const { container } = render(<Component />);

    expect(container.childElementCount).toBe(0);
  });
});

describe("ExampleCard", () => {
  it.each([
    ["an error", new Error("broken demo"), "Failed to render: broken demo"],
    ["another value", "plain failure", "Failed to render: plain failure"],
  ])("reports %s thrown by its example", async (_kind, thrown, message) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const Broken = (): ReactElement => {
      throw thrown;
    };

    render(<ExampleCard name="c-broken-1" Component={Broken} />);

    expect(await screen.findByText(message)).toBeDefined();
  });
});
