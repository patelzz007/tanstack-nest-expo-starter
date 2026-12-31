import { FloatingLabelFrame } from "@repo/ui/components/floating-label-frame";
import { Input } from "@repo/ui/components/input";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@repo/ui/components/input-group";
import { Textarea } from "@repo/ui/components/textarea";
import {
  FLOATING_LABEL_BLANK_PLACEHOLDER,
  floatingLabelOutlineVariants,
  floatingLabelTextVariants,
} from "@repo/ui/lib/form/field-variants";
import { render, screen } from "@testing-library/react";

import { accessibilityViolations } from "../../../test/axe";

/** The floating-label frame around the control a label names. */
function frameOf(name: string): HTMLElement {
  const frame = screen.getByLabelText(name).closest<HTMLElement>("[data-slot=floating-label-field]");
  if (frame === null) {
    throw new Error(`No floating-label frame around "${name}"`);
  }
  return frame;
}

describe("FloatingLabelFrame", () => {
  it("names its control with a real label, and cuts the outline's gap from a hidden copy of it", (): void => {
    render(
      <FloatingLabelFrame label="Email" htmlFor="email">
        <input id="email" placeholder=" " />
      </FloatingLabelFrame>,
    );

    expect(screen.getByRole("textbox", { name: "Email" })).toBeTruthy();
    const outline = frameOf("Email").querySelector("[data-slot=floating-label-outline]");
    expect(outline?.getAttribute("aria-hidden")).toBe("true");
    expect(outline?.querySelector("legend")?.textContent).toBe("Email");
  });

  it("carries the field's state, and says when a control it cannot read holds a value", (): void => {
    render(
      <FloatingLabelFrame label="Day" htmlFor="day" state="error" filled>
        <button id="day" type="button">
          1 May
        </button>
      </FloatingLabelFrame>,
    );

    const frame = frameOf("Day");
    expect(frame.dataset.state).toBe("error");
    expect(frame.dataset.filled).toBe("true");
  });

  it("leaves `filled` off by default, so the frame reads the control itself", (): void => {
    render(
      <FloatingLabelFrame label="Name" htmlFor="name">
        <input id="name" placeholder=" " />
      </FloatingLabelFrame>,
    );

    expect(frameOf("Name").dataset.filled).toBeUndefined();
    expect(frameOf("Name").dataset.state).toBe("default");
  });

  it("draws an error's outline and label in the destructive colour", (): void => {
    expect(floatingLabelOutlineVariants({ state: "error" })).toContain("border-destructive");
    expect(floatingLabelTextVariants({ state: "error" })).toContain("text-destructive");
    expect(floatingLabelTextVariants({ multiline: true })).toContain("top-2");
    expect(floatingLabelTextVariants({ size: "sm" })).toContain("text-sm");
  });
});

describe("Input with a floating label", () => {
  it("is named by its label, and gets a blank placeholder so an empty field can be told from a filled one", (): void => {
    render(<Input id="name" label="Full name" />);

    const input = screen.getByRole<HTMLInputElement>("textbox", { name: "Full name" });
    expect(input.placeholder).toBe(FLOATING_LABEL_BLANK_PLACEHOLDER);
  });

  it("keeps the caller's placeholder, shown while the field has focus", (): void => {
    render(<Input id="name" label="Full name" placeholder="Ada Lovelace" />);

    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Full name" }).placeholder).toBe("Ada Lovelace");
  });

  it("names itself without an id, styles the box with className and the text with controlClassName", (): void => {
    render(<Input label="Code" className="h-11" controlClassName="font-mono" />);

    const input = screen.getByRole("textbox", { name: "Code" });
    expect(input.className).toContain("font-mono");
    expect(frameOf("Code").className).toContain("h-11");
  });

  it("puts an invalid field's state on the frame, and keeps the control's own ring off", (): void => {
    render(<Input id="email" label="Email" aria-invalid="true" />);

    expect(frameOf("Email").dataset.state).toBe("error");
    expect(screen.getByRole("textbox", { name: "Email" }).getAttribute("aria-invalid")).toBe("true");
  });

  it("renders the plain box, with no frame, without a label", (): void => {
    render(<Input aria-label="Search" placeholder="Search" />);

    const input = screen.getByRole<HTMLInputElement>("textbox", { name: "Search" });
    expect(input.closest("[data-slot=floating-label-field]")).toBeNull();
    expect(input.placeholder).toBe("Search");
  });

  it("passes an axe scan", async (): Promise<void> => {
    render(<Input id="email" label="Email" defaultValue="ada@example.com" />);

    await expect(accessibilityViolations(document.body)).resolves.toStrictEqual([]);
  });
});

describe("Textarea with a floating label", () => {
  it("rests its label on the first line and is named by it", (): void => {
    render(<Textarea id="message" label="Message" controlClassName="resize-none" />);

    const textarea = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Message" });
    expect(textarea.placeholder).toBe(FLOATING_LABEL_BLANK_PLACEHOLDER);
    expect(textarea.className).toContain("resize-none");
    expect(frameOf("Message").querySelector("[data-slot=floating-label]")?.className).toContain("top-2");
  });

  it("names itself without an id and keeps the caller's placeholder", (): void => {
    render(<Textarea label="Notes" placeholder="Write a few lines" />);

    expect(screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Notes" }).placeholder).toBe("Write a few lines");
  });

  it("renders the plain box without a label", (): void => {
    render(<Textarea aria-label="Comment" />);

    expect(screen.getByRole("textbox", { name: "Comment" }).closest("[data-slot=floating-label-field]")).toBeNull();
  });
});

describe("InputGroup with a floating label", () => {
  it("frames the group around its addons and names the control", (): void => {
    render(
      <InputGroup label="Minimum spend" htmlFor="min-spend" className="max-w-56">
        <InputGroupInput id="min-spend" placeholder="No minimum" />
        <InputGroupAddon>
          <InputGroupText>RM</InputGroupText>
        </InputGroupAddon>
      </InputGroup>,
    );

    expect(screen.getByRole("textbox", { name: "Minimum spend" })).toBeTruthy();
    const frame = frameOf("Minimum spend");
    expect(frame.className).toContain("max-w-56");
    expect(frame.querySelector("[data-slot=input-group]")?.className).not.toContain("border-input");
  });

  it("draws its own outline without a label, and ignores a label with no control to name", (): void => {
    render(
      <>
        <InputGroup data-testid="plain">
          <InputGroupInput aria-label="Amount" />
        </InputGroup>
        <InputGroup label="Orphan" data-testid="orphan">
          <InputGroupInput aria-label="Orphan amount" />
        </InputGroup>
      </>,
    );

    expect(screen.getByTestId("plain").className).toContain("border-input");
    expect(screen.getByTestId("orphan").closest("[data-slot=floating-label-field]")).toBeNull();
  });
});

describe("Loading fields with a floating label", () => {
  it("mark the framed control as loading, as the plain controls do", (): void => {
    render(
      <>
        <Input label="Email" loading />
        <Textarea label="Notes" loading />
      </>,
    );

    expect(screen.getByRole("textbox", { name: "Email" }).dataset.loading).toBe("");
    expect(screen.getByRole("textbox", { name: "Notes" }).dataset.loading).toBe("");
  });
});

describe("Loading fields without a label", () => {
  it("mark the plain control as loading", () => {
    render(
      <>
        <Input aria-label="Email" loading />
        <Textarea aria-label="Notes" loading />
      </>,
    );

    expect(screen.getByRole("textbox", { name: "Email" })).toHaveAttribute("data-loading", "");
    expect(screen.getByRole("textbox", { name: "Notes" })).toHaveAttribute("data-loading", "");
  });
});
