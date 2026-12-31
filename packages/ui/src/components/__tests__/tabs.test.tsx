import { Tabs, TabsContent, TabsList, TabsTrigger } from "@repo/ui/components/tabs";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";

type DemoProps = {
  onValueChange?: (value: string) => void;
  variant?: "line";
  orientation?: "vertical";
};

const Demo = ({ onValueChange, variant, orientation }: DemoProps) => (
  <Tabs defaultValue="account" orientation={orientation} onValueChange={(value: string) => onValueChange?.(value)}>
    <TabsList variant={variant} activateOnFocus>
      <TabsTrigger value="account">Account</TabsTrigger>
      <TabsTrigger value="password">Password</TabsTrigger>
      <TabsTrigger value="billing" disabled>
        Billing
      </TabsTrigger>
    </TabsList>
    <TabsContent value="account">Account form</TabsContent>
    <TabsContent value="password">Password form</TabsContent>
    <TabsContent value="billing">Billing form</TabsContent>
  </Tabs>
);

describe("Tabs", () => {
  it("shows only the selected panel", () => {
    render(<Demo />);

    expect(screen.getByRole("tab", { name: "Account" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel", { name: "Account" })).toHaveTextContent("Account form");
    expect(screen.queryByText("Password form")).not.toBeInTheDocument();
  });

  it("switches panel on click", async () => {
    const onValueChange = vi.fn();
    render(<Demo onValueChange={onValueChange} />);

    await userEvent.click(screen.getByRole("tab", { name: "Password" }));

    expect(onValueChange).toHaveBeenCalledWith("password");
    expect(screen.getByRole("tabpanel", { name: "Password" })).toHaveTextContent("Password form");
  });

  it("switches with the arrow keys", async () => {
    render(<Demo />);

    await userEvent.tab();
    await userEvent.keyboard("{ArrowRight}");

    expect(screen.getByRole("tab", { name: "Password" })).toHaveFocus();
    expect(screen.getByRole("tabpanel", { name: "Password" })).toHaveTextContent("Password form");
  });

  it("does not select a disabled tab", async () => {
    const onValueChange = vi.fn();
    render(<Demo onValueChange={onValueChange} />);

    await userEvent.click(screen.getByRole("tab", { name: "Billing" }));

    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Account form");
  });

  it("supports the line variant", () => {
    render(<Demo variant="line" />);

    expect(screen.getByRole("tablist")).toHaveAttribute("data-variant", "line");
  });

  it("announces vertical tabs and switches them with the down arrow", async () => {
    render(<Demo orientation="vertical" />);

    await userEvent.tab();
    await userEvent.keyboard("{ArrowDown}");

    expect(screen.getByRole("tablist")).toHaveAttribute("aria-orientation", "vertical");
    expect(screen.getByRole("tab", { name: "Password" })).toHaveFocus();
  });
});

describe("Tabs refs", () => {
  it("forwards every part's ref", () => {
    const root = createRef<HTMLDivElement>();
    const list = createRef<HTMLDivElement>();
    const trigger = createRef<HTMLButtonElement>();
    const content = createRef<HTMLDivElement>();
    render(
      <Tabs ref={root} defaultValue="one">
        <TabsList ref={list}>
          <TabsTrigger ref={trigger} value="one">
            One
          </TabsTrigger>
        </TabsList>
        <TabsContent ref={content} value="one">
          First
        </TabsContent>
      </Tabs>,
    );

    expect([root, list, trigger, content].map((ref) => ref.current?.dataset["slot"])).toEqual([
      "tabs",
      "tabs-list",
      "tabs-trigger",
      "tabs-content",
    ]);
  });
});
