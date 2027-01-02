import { AvatarCell } from "@repo/ui/components/data-table-cells/avatar/avatar-cell";
import { DATA_TABLE_CELL_DENSITIES } from "@repo/ui/components/data-table-cells/shared/cell-types";
import { cleanup, render, screen } from "@testing-library/react";

import { accessibilityViolations } from "../../../../../test/axe";

interface Person {
  readonly name: string;
  readonly email: string;
  readonly photo: string | null;
}

const PERSON: Person = { name: "Siti Aminah", email: "siti@example.com", photo: "https://cdn.example.com/siti.png" };

afterEach(() => {
  cleanup();
});

describe("AvatarCell", () => {
  it("shows the initials fallback and the name, with a second line", async () => {
    const { container } = render(
      <AvatarCell
        row={PERSON}
        value={PERSON.name}
        config={{ imageFor: (row) => row.photo, descriptionFor: (row) => row.email }}
      />,
    );
    expect(screen.getByText("SA")).toBeDefined();
    expect(screen.getByText("Siti Aminah")).toBeDefined();
    expect(screen.getByText("siti@example.com").className).toContain("text-muted-foreground");
    expect(container.querySelector('[data-slot="avatar"]')?.getAttribute("aria-hidden")).toBe("true");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("keeps the name for screen readers when it is hidden, and squares things that are not people", () => {
    const { container } = render(
      <AvatarCell row={PERSON} value="ignored" config={{ nameFor: (row) => row.name, showName: false, shape: "square" }} />,
    );
    expect(screen.getByText("Siti Aminah").closest(".sr-only")).not.toBeNull();
    expect(container.querySelector('[data-slot="avatar"]')?.className).toContain("rounded-md");
  });

  it("never loads an image from an unsafe address", () => {
    const { container } = render(
      <>
        <AvatarCell row={PERSON} value="Evil" config={{ imageFor: () => "javascript:alert(1)" }} />
        <AvatarCell row={PERSON} value="None" config={{ imageFor: () => null }} />
      </>,
    );
    expect(container.querySelector("img")).toBeNull();
  });

  it("names empty and unreadable values", () => {
    render(
      <>
        <AvatarCell row={PERSON} value={null} config={{}} />
        <AvatarCell row={PERSON} value={7} config={{}} />
      </>,
    );
    expect(screen.getByText("No value")).toBeDefined();
    expect(screen.getByText("Invalid value")).toBeDefined();
  });

  it.each(DATA_TABLE_CELL_DENSITIES)("sizes the avatar for the %s density, right to left too", (density) => {
    const { container } = render(
      <div dir="rtl">
        <AvatarCell row={PERSON} value="Ali" config={{}} density={density} />
      </div>,
    );
    const sizes = { compact: "size-5", default: "size-6", spacious: "size-8" };
    expect(container.querySelector('[data-slot="avatar"]')?.className).toContain(sizes[density]);
  });
});
