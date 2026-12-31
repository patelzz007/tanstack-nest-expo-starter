import { Checkbox } from "@repo/ui/components/checkbox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
  FieldTitle,
} from "@repo/ui/components/field";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

describe("Field", () => {
  it("labels its control so clicking the label focuses it", async () => {
    render(
      <Field>
        <FieldLabel htmlFor="email">Email</FieldLabel>
        <input id="email" />
        <FieldDescription>We never share it.</FieldDescription>
      </Field>,
    );

    await userEvent.click(screen.getByText("Email"));

    expect(screen.getByRole("textbox", { name: "Email" })).toHaveFocus();
    expect(screen.getByRole("group")).toHaveAttribute("data-orientation", "vertical");
  });

  it("names a fieldset from its legend", () => {
    render(
      <FieldSet>
        <FieldLegend>Address</FieldLegend>
        <FieldSeparator>or</FieldSeparator>
      </FieldSet>,
    );

    expect(screen.getByRole("group", { name: "Address" })).toHaveTextContent("or");
  });

  it("renders no alert without errors", () => {
    render(<FieldError errors={[]} />);

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows a repeated message once, without a list", () => {
    render(<FieldError errors={[{ message: "Required" }, { message: "Required" }]} />);

    expect(screen.getByRole("alert")).toHaveTextContent(/^Required$/);
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("lists distinct messages and skips blank ones", () => {
    render(<FieldError errors={[{ message: "Too short" }, undefined, { message: "Needs a digit" }]} />);

    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Too short", "Needs a digit"]);
  });

  it("prefers explicit children over errors", () => {
    render(<FieldError errors={[{ message: "Ignored" }]}>Custom</FieldError>);

    expect(screen.getByRole("alert")).toHaveTextContent(/^Custom$/);
  });

  it("groups fields under a title with their content", () => {
    render(
      <FieldGroup>
        <Field>
          <FieldContent>
            <FieldTitle>Plan</FieldTitle>
          </FieldContent>
        </Field>
      </FieldGroup>,
    );

    expect(screen.getByText("Plan").parentElement).toHaveAttribute("data-slot", "field-content");
    expect(screen.getByRole("group").parentElement).toHaveAttribute("data-slot", "field-group");
  });
});

describe("a field inside its label (a choice card)", () => {
  it("is not a group, so the label names the control", () => {
    render(
      <FieldLabel>
        <Field orientation="horizontal">
          <Checkbox />
          <FieldTitle>Notifications</FieldTitle>
        </Field>
      </FieldLabel>,
    );

    expect(screen.getByRole("checkbox", { name: "Notifications" })).toBeInTheDocument();
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });
});
