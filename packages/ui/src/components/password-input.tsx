"use client";

import { FloatingLabelFrame } from "@repo/ui/components/floating-label-frame";
import type { InputProps } from "@repo/ui/components/input";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@repo/ui/components/input-group";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { resolveFieldState } from "@repo/ui/lib/form/field-state";
import { FLOATING_LABEL_BLANK_PLACEHOLDER, floatingLabelControlClasses } from "@repo/ui/lib/form/field-variants";
import { cn } from "cn";
import { Eye, EyeOff } from "lucide-react";
import * as React from "react";

/** The copy of the show/hide toggle and the caps-lock hint. */
export interface PasswordInputLabels {
  /** Accessible name of the toggle while the password is masked. */
  readonly show: string;
  /** Accessible name of the toggle while the password is visible. */
  readonly hide: string;
  /** The hint shown while Caps Lock is on. */
  readonly capsLockOn: string;
}

const DEFAULT_LABELS: PasswordInputLabels = { show: "Show password", hide: "Hide password", capsLockOn: "Caps Lock is on" };

export type PasswordInputProps = InputProps & {
  /** Controlled visibility. Pair with `onVisibleChange`; omit both for the uncontrolled toggle. */
  readonly visible?: boolean;
  /** Initial visibility when uncontrolled. */
  readonly defaultVisible?: boolean;
  /** Fired with the next visibility whenever the toggle is pressed. */
  readonly onVisibleChange?: (visible: boolean) => void;
  /** The component's copy; English by default. */
  readonly labels?: PasswordInputLabels | undefined;
};

/**
 * Password input with two UX affordances:
 * - **Show/hide toggle** — an inline eye button flips the field between
 *   `type="password"` and `type="text"`. Controlled via `visible` /
 *   `onVisibleChange`, or uncontrolled (`defaultVisible`).
 * - **Caps-lock warning** — when the field has focus and Caps Lock is on, a
 *   small warning hint appears below (the classic "your password will be typed
 *   in capitals" nudge).
 *
 * Pure presentational: value/onChange flow in via props, exactly like the base
 * `Input`.
 *
 * Ref forwarding: the ref lands on the inner `<input>` so a form library's
 * focus-on-error and other focus management work.
 *
 * Event contract: `onChange`/`onBlur`/`onFocus` pass straight
 * through to the input. `onKeyDown`/`onKeyUp` are *composed* with the internal
 * caps-lock detector (never clobbered), and `onBlur` also clears the stale
 * caps-lock hint.
 */
const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(function PasswordInput(
  {
    className,
    onChange,
    onBlur,
    onFocus,
    onKeyDown,
    onKeyUp,
    visible: visibleProp,
    defaultVisible = false,
    onVisibleChange,
    labels: labelsProp,
    label,
    controlClassName,
    id,
    placeholder,
    ...props
  },
  ref,
): React.JSX.Element {
  const labels = useUiKitLabels("passwordInput", DEFAULT_LABELS, labelsProp);
  const generatedId = React.useId();
  const [visibleState, setVisibleState] = React.useState(defaultVisible);
  const isVisibilityControlled = visibleProp !== undefined;
  const visible = isVisibilityControlled ? visibleProp : visibleState;
  const [capsLock, setCapsLock] = React.useState(false);

  const handleToggle = React.useCallback((): void => {
    const next = !visible;
    if (!isVisibilityControlled) {
      setVisibleState(next);
    }
    onVisibleChange?.(next);
  }, [isVisibilityControlled, onVisibleChange, visible]);

  // Caps Lock is reported per-keypress via `getModifierState` (a KeyboardEvent
  // API — not available on focus), so the hint appears as soon as the user
  // starts typing with Caps Lock on.
  const handleCapsLockChange = React.useCallback((event: React.KeyboardEvent<HTMLInputElement>): void => {
    setCapsLock(event.getModifierState("CapsLock"));
  }, []);

  // Compose the internal caps-lock detection with consumer handlers instead of
  // clobbering them (the spread `{...props}` comes first, so the explicit
  // props below — including the visibility-driven `type` — always win, but
  // never at the consumer's expense).
  const handleKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>): void => {
      handleCapsLockChange(event);
      onKeyDown?.(event);
    },
    [handleCapsLockChange, onKeyDown],
  );

  const handleKeyUp = React.useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>): void => {
      handleCapsLockChange(event);
      onKeyUp?.(event);
    },
    [handleCapsLockChange, onKeyUp],
  );

  // Tabbing away with Caps Lock on must not leave a stale warning behind.
  const handleBlur = React.useCallback(
    (event: React.FocusEvent<HTMLInputElement>): void => {
      setCapsLock(false);
      onBlur?.(event);
    },
    [onBlur],
  );

  const toggleLabel = visible ? labels.hide : labels.show;
  const isFloating = label !== undefined;
  const floatingControlId = id ?? generatedId;
  const controlId = isFloating ? floatingControlId : id;

  const group = (
    <InputGroup variant={isFloating ? "bare" : "outline"} className={isFloating ? "grow" : undefined}>
      <InputGroupInput
        {...props}
        ref={ref}
        id={controlId}
        placeholder={isFloating ? (placeholder ?? FLOATING_LABEL_BLANK_PLACEHOLDER) : placeholder}
        type={visible ? "text" : "password"}
        onChange={onChange}
        onBlur={handleBlur}
        onFocus={onFocus}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        // In a floating-label frame the frame dims a disabled or busy field as a whole, so the control does not dim itself again.
        className={isFloating ? cn(floatingLabelControlClasses, "opacity-100", controlClassName) : className}
      />
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={handleToggle}
          aria-label={toggleLabel}
          title={toggleLabel}
        >
          {visible ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );

  return (
    <div className="space-y-1.5">
      {isFloating ? (
        <FloatingLabelFrame
          label={label}
          htmlFor={floatingControlId}
          state={resolveFieldState({ disabled: props.disabled, loading: props.loading, ariaInvalid: props["aria-invalid"] })}
          size={props.size}
          className={className}
        >
          {group}
        </FloatingLabelFrame>
      ) : (
        group
      )}

      {capsLock ? (
        <p
          role="status"
          data-slot="password-input-caps-lock"
          className="flex items-center gap-1.5 text-xs text-warning-foreground"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-3.5"
            aria-hidden="true"
          >
            <path d="M12 2v8" />
            <path d="m4.93 10.93 1.41 1.41" />
            <path d="M2 18h2" />
            <path d="M20 18h2" />
            <path d="m19.07 10.93-1.41 1.41" />
            <path d="M22 22H2" />
            <path d="m8 6 4-4 4 4" />
            <path d="M16 18a4 4 0 0 0-8 0" />
          </svg>
          {labels.capsLockOn}
        </p>
      ) : null}
    </div>
  );
});

export { PasswordInput };
