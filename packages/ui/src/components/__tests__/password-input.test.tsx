import { PasswordInput, type PasswordInputLabels } from "@repo/ui/components/password-input";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { accessibilityViolations } from "../../../test/axe";

afterEach((): void => {
  cleanup();
});

describe("PasswordInput ref", () => {
  it("PasswordInput forwards its ref to the inner input", (): void => {
    const ref: { readonly current: HTMLInputElement | null } = { current: null };

    render(<PasswordInput ref={ref} data-testid="password" />);
    const input = screen.getByTestId("password");
    expect(ref.current).toBe(input);
    expect(ref.current).toBeInstanceOf(HTMLInputElement);
  });
});

describe("PasswordInput event contract", () => {
  it("PasswordInput composes onKeyDown/onKeyUp with the caps-lock detector", (): void => {
    const onKeyDown = vi.fn();
    const onKeyUp = vi.fn();
    const onChange = vi.fn();

    // jsdom's KeyboardEvent.prototype.getModifierState cannot be overridden
    // via event init, so stub the prototype (the component calls it on the
    // received event).
    const getModifierState = vi.spyOn(KeyboardEvent.prototype, "getModifierState").mockReturnValue(true);

    try {
      render(<PasswordInput onKeyDown={onKeyDown} onKeyUp={onKeyUp} onChange={onChange} data-testid="password" />);
      const input = screen.getByTestId("password");

      fireEvent.keyDown(input, { key: "a" });
      expect(onKeyDown).toHaveBeenCalledTimes(1);
      expect(getModifierState).toHaveBeenCalledWith("CapsLock");
      // Caps-lock hint appears (the internal detector ran too).
      expect(screen.getByText("Caps Lock is on")).toBeTruthy();

      getModifierState.mockReturnValue(false);
      fireEvent.keyUp(input, { key: "a" });
      expect(onKeyUp).toHaveBeenCalledTimes(1);
      expect(screen.queryByText("Caps Lock is on")).toBeNull();

      fireEvent.change(input, { target: { value: "secret" } });
      expect(onChange).toHaveBeenCalledTimes(1);
    } finally {
      getModifierState.mockRestore();
    }
  });

  it("PasswordInput clears the caps-lock hint on blur and still calls onBlur", (): void => {
    const onBlur = vi.fn();

    const getModifierState = vi.spyOn(KeyboardEvent.prototype, "getModifierState").mockReturnValue(true);

    try {
      render(<PasswordInput onBlur={onBlur} data-testid="password" />);
      const input = screen.getByTestId("password");

      fireEvent.keyDown(input, { key: "a" });
      expect(screen.getByText("Caps Lock is on")).toBeTruthy();

      fireEvent.blur(input);
      expect(onBlur).toHaveBeenCalledTimes(1);
      expect(screen.queryByText("Caps Lock is on")).toBeNull();
    } finally {
      getModifierState.mockRestore();
    }
  });
});

describe("PasswordInput visibility toggle", () => {
  const LABELS: PasswordInputLabels = { show: "Afficher", hide: "Masquer", capsLockOn: "Verr. Maj activé" };

  it("toggles visibility on its own when uncontrolled", (): void => {
    render(<PasswordInput data-testid="password" />);
    const input = screen.getByTestId("password");
    expect(input.getAttribute("type")).toBe("password");

    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(input.getAttribute("type")).toBe("text");
    expect(screen.getByRole("button", { name: "Hide password" })).toBeTruthy();
  });

  it("follows the parent's visible prop and reports the next value", (): void => {
    const onVisibleChange = vi.fn();
    const { rerender } = render(
      <PasswordInput data-testid="password" visible={false} onVisibleChange={onVisibleChange} labels={LABELS} />,
    );
    const input = screen.getByTestId("password");

    fireEvent.click(screen.getByRole("button", { name: "Afficher" }));
    expect(onVisibleChange).toHaveBeenCalledWith(true);
    // Controlled: nothing changes until the parent flips the prop.
    expect(input.getAttribute("type")).toBe("password");

    rerender(<PasswordInput data-testid="password" visible onVisibleChange={onVisibleChange} labels={LABELS} />);
    expect(input.getAttribute("type")).toBe("text");
    expect(screen.getByRole("button", { name: "Masquer" })).toBeTruthy();
  });

  it("keeps the visibility-driven type even when a type prop is passed", (): void => {
    render(<PasswordInput data-testid="password" type="email" defaultVisible />);
    expect(screen.getByTestId("password").getAttribute("type")).toBe("text");
  });
});

describe("PasswordInput accessibility", () => {
  it("reaches the visibility toggle with the keyboard", async () => {
    const user = userEvent.setup();
    const { container } = render(<PasswordInput aria-label="Password" />);

    await user.tab();
    await user.tab();
    expect(screen.getByRole("button", { name: "Show password" })).toHaveFocus();
    await user.keyboard("{Enter}");

    expect(screen.getByRole("button", { name: "Hide password" })).toHaveFocus();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("names a floating-label field from its label, with a generated or given id", () => {
    const { rerender } = render(<PasswordInput label="Password" />);
    expect(screen.getByLabelText("Password").getAttribute("type")).toBe("password");

    rerender(<PasswordInput label="Password" id="secret" />);
    expect(screen.getByLabelText("Password").getAttribute("id")).toBe("secret");
  });
});
