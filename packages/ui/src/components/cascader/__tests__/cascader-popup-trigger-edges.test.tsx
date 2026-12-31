import { Cascader, CascaderChips, CascaderList } from "@repo/ui/components/cascader/cascader";
import { CascaderAction, CascaderFooter } from "@repo/ui/components/cascader/cascader-footer";
import { CascaderItems } from "@repo/ui/components/cascader/cascader-item";
// @vitest-environment jsdom
// The popup and the triggers at their edges. A touch open hands focus to the popup, not the field (no keyboard pops
// up over the rows); Tab from the field moves to the footer's first command; invalid chips say so.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

import { openPicker, PRODUCE, ProducePicker, searchField } from "./cascader-fixtures";

afterEach((): void => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("CascaderContent edges", (): void => {
  it("hands focus to the popup itself on a touch open", async (): Promise<void> => {
    render(<ProducePicker items={PRODUCE} />);
    const trigger = screen.getByRole("combobox", { name: "Produce" });

    act((): void => {
      // `detail: 1`: Base UI reads a click with no count as a KEYBOARD press, and the click would overwrite the touch.
      fireEvent.pointerDown(trigger, { pointerType: "touch" });
      fireEvent.mouseDown(trigger, { detail: 1 });
      fireEvent.pointerUp(trigger, { pointerType: "touch" });
      fireEvent.mouseUp(trigger, { detail: 1 });
      fireEvent.click(trigger, { detail: 1 });
    });

    const popup = await screen.findByRole("dialog");
    await act(async (): Promise<void> => {
      await new Promise((resolve: (value: null) => void): void => {
        requestAnimationFrame((): void => {
          resolve(null);
        });
      });
    });
    expect(document.activeElement).not.toBe(searchField());
    expect(document.activeElement).toBe(popup);
  });

  it("moves Tab from the field to the footer's first command", (): void => {
    render(
      <ProducePicker
        items={PRODUCE}
        panelChildren={
          <>
            <CascaderList>
              <CascaderItems />
            </CascaderList>
            <CascaderFooter>
              <CascaderAction>Manage</CascaderAction>
            </CascaderFooter>
          </>
        }
      />,
    );
    openPicker();
    const field = searchField();
    act((): void => {
      field.focus();
    });

    act((): void => {
      fireEvent.keyDown(field, { key: "Tab" });
    });

    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Manage" }));
  });
});

describe("CascaderChips edges", (): void => {
  it("marks invalid chips", (): void => {
    render(
      <Cascader items={PRODUCE} multiple invalid>
        <CascaderChips />
      </Cascader>,
    );

    const chips = document.querySelector('[data-slot="cascader-chips"]');
    expect(chips?.getAttribute("aria-invalid")).toBe("true");
    expect(chips?.hasAttribute("data-invalid")).toBe(true);
  });
});
