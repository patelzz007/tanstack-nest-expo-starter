import { TooltipProvider } from "@repo/ui/components/tooltip";
import { render, waitFor } from "@testing-library/react";
import { Component, createElement, type ComponentType, type ErrorInfo, type ReactNode } from "react";

type ExampleModule = Record<string, ComponentType>;

const modules = import.meta.glob<ExampleModule>("../c-*.tsx");

class Boundary extends Component<{ onError: (error: Error, info: ErrorInfo) => void; children: ReactNode }, { failed: boolean }> {
  public state = { failed: false };

  public static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    this.props.onError(error, info);
  }

  public render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

describe("ReUI examples", () => {
  it("finds all of them", () => {
    // 55 until #51 deleted the 34 c-data-grid examples, which are rebuilt in the admin showcase.
    expect(Object.keys(modules)).toHaveLength(21);
  });

  it.each(Object.entries(modules))("%s renders", async (_path, load) => {
    const module = await load();
    const Example =
      module["Pattern"] ??
      Object.entries(module)
        .find(([name]) => /^[A-Z]/.test(name))
        ?.at(1);
    const errors: string[] = [];

    expect(Example).toBeDefined();

    const { container } = render(
      <Boundary onError={(error) => errors.push(error.message)}>
        <TooltipProvider>{createElement(Example ?? (() => null))}</TooltipProvider>
      </Boundary>,
    );

    await waitFor(() => expect(errors).toEqual([]));
    expect(container.ownerDocument.body).not.toBeEmptyDOMElement();
  });
});
