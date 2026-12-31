"use client";

// A confirmation dialog on Base UI's alert dialog: width and density presets, severity tones, and the guards a real
// confirmation needs (a typed keyword, a required reason, a countdown, a remembered choice).

import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog";
import type { BaseUIEvent } from "@base-ui/react/types";
import { Button } from "@repo/ui/components/button";
import { Checkbox } from "@repo/ui/components/checkbox";
import { Kbd } from "@repo/ui/components/kbd";
import { Textarea } from "@repo/ui/components/textarea";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import { Loader2Icon } from "lucide-react";
import * as React from "react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { z } from "zod";

// ── Zod schemas ─────────────

/** Dialog width presets. */
const alertDialogWidthSchema = z.enum(["sm", "md", "lg", "full"]);

/** Dialog density presets. */
const alertDialogSizeSchema = z.enum(["sm", "default", "lg"]);

/** Escalation tier driving the icon tile + confirm tone. */
const alertDialogSeveritySchema = z.enum(["info", "warning", "critical"]);

/** Button ordering — `actionOrder` on desktop, `stackOrder` on mobile. */
const alertDialogActionOrderSchema = z.enum(["confirm-first", "cancel-first"]);

/** Header alignment. */
const alertDialogAlignSchema = z.enum(["center", "start"]);

type AlertDialogWidth = z.infer<typeof alertDialogWidthSchema>;
type AlertDialogSize = z.infer<typeof alertDialogSizeSchema>;
type AlertDialogSeverity = z.infer<typeof alertDialogSeveritySchema>;
type AlertDialogActionOrder = z.infer<typeof alertDialogActionOrderSchema>;
type AlertDialogAlign = z.infer<typeof alertDialogAlignSchema>;

// ── CVA variants ───────────────

/** Milliseconds per second — converts `delaySeconds` and drives the 1s countdown tick. */
const MS_PER_SECOND = 1000;

/**
 * Popup surface. `size` is the density preset; `width` is the explicit max-width override —
 * pass one or the other, `width` wins (see `resolveContentVariants`).
 *
 * The popup itself scrolls, not a box inside its padding: such a box cuts off the focus ring of a button at its edge.
 * The scrolling is `!important` because a dialog that clips its corners with `overflow-hidden` must still reach its
 * buttons on a short screen.
 */
const alertDialogContentVariants = cva(
  "group/alert-dialog-content fixed start-1/2 top-1/2 z-overlay grid max-h-[min(85dvh,640px)] w-full -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto! rounded-xl bg-popover p-6 text-popover-foreground shadow-xl ring-1 ring-foreground/10 duration-100 outline-none rtl:translate-x-1/2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 motion-safe:data-open:animate-in data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 motion-safe:data-closed:animate-out",
  {
    variants: {
      size: {
        sm: "max-w-sm",
        default: "max-w-md sm:max-w-lg",
        lg: "max-w-lg sm:max-w-2xl",
      },
      width: {
        sm: "max-w-sm",
        md: "max-w-md",
        lg: "max-w-lg",
        full: "max-w-3xl",
      },
    },
  },
);

/** `width` replaces the size preset entirely (its responsive `sm:max-w-*` included). */
function resolveContentVariants(size: AlertDialogSize, width: AlertDialogWidth | undefined): string {
  return width !== undefined ? alertDialogContentVariants({ width }) : alertDialogContentVariants({ size });
}

/** Header icon tile — `severity` drives the tone. */
const alertDialogMediaVariants = cva(
  "mb-2 inline-flex size-12 items-center justify-center rounded-lg transition-colors [&_svg:not([class*='size-'])]:size-6",
  {
    variants: {
      severity: {
        info: "bg-info/10 text-info",
        warning: "bg-warning/10 text-warning",
        critical: "bg-destructive/10 text-destructive",
      },
    },
    defaultVariants: {
      severity: "info",
    },
  },
);

// severity → confirm button variant.

const SEVERITY_CONFIRM_VARIANTS: Readonly<Record<AlertDialogSeverity, "default" | "destructive">> = {
  info: "default",
  warning: "default",
  critical: "destructive",
};

/** The alert dialog's copy. */
export interface AlertDialogLabels {
  readonly confirm: string;
  readonly cancel: string;
  readonly loading: string;
  readonly close: string;
  readonly typeKeywordBefore: string;
  readonly typeKeywordAfter: string;
  readonly reasonLabel: string;
  readonly reasonPlaceholder: string;
  readonly dontAskAgain: string;
}

const DEFAULT_LABELS: AlertDialogLabels = {
  confirm: "Confirm",
  cancel: "Cancel",
  loading: "Working…",
  close: "Close dialog",
  typeKeywordBefore: "Type",
  typeKeywordAfter: "to confirm",
  reasonLabel: "Reason (required)",
  reasonPlaceholder: "Explain why this change is needed…",
  dontAskAgain: "Don't ask again",
};

// ── Root ────────────────────────────────────
//
// base-ui's AlertDialogRoot is a plain function component — it does NOT accept
// a `ref` prop (it exposes imperative control via `actionsRef`/`handle`
// instead). So this wrapper is a plain function too, exactly like `dialog.tsx`.
// The action/cancel/trigger children still forward refs (see below).

export interface AlertDialogProps extends AlertDialogPrimitive.Root.Props {
  /** Fired when the dialog closes via cancel/Escape. */
  readonly onDismiss?: () => void;
}

/** A modal that demands an answer, on Base UI's alert dialog: a backdrop click does not close it, focus is trapped, Escape cancels. */
function AlertDialog({ onDismiss, onOpenChange, ...props }: AlertDialogProps): React.JSX.Element {
  // Bridge base-ui's open-change (fires with `open=false` on close) to the
  // smart component's dismiss analytics hook.
  const handleOpenChange = useCallback(
    (open: boolean, details: AlertDialogPrimitive.Root.ChangeEventDetails): void => {
      if (!open) {
        onDismiss?.();
      }
      onOpenChange?.(open, details);
    },
    [onDismiss, onOpenChange],
  );

  return <AlertDialogPrimitive.Root data-slot="alert-dialog" onOpenChange={handleOpenChange} {...props} />;
}

// ── Trigger / Portal / Overlay ──────────────────────────────────────────────

/** The button that opens the dialog. Pass your `Button` through `render`. */
const AlertDialogTrigger = React.forwardRef<HTMLButtonElement, AlertDialogPrimitive.Trigger.Props>(function AlertDialogTrigger(
  { ...props },
  ref,
): React.JSX.Element {
  return <AlertDialogPrimitive.Trigger ref={ref} data-slot="alert-dialog-trigger" {...props} />;
});

/** Moves the dialog to the end of `body`. Used by `AlertDialogContent`. */
function AlertDialogPortal({ ...props }: AlertDialogPrimitive.Portal.Props): React.JSX.Element {
  return <AlertDialogPrimitive.Portal data-slot="alert-dialog-portal" {...props} />;
}

/** The backdrop behind the dialog. Used by `AlertDialogContent`. */
const AlertDialogOverlay = React.forwardRef<HTMLDivElement, AlertDialogPrimitive.Backdrop.Props>(function AlertDialogOverlay(
  { className, ...props },
  ref,
): React.JSX.Element {
  return (
    <AlertDialogPrimitive.Backdrop
      ref={ref}
      data-slot="alert-dialog-overlay"
      // Token-based backdrop (`--scrim`), not a raw `bg-black/10`.
      className={cn(
        "fixed inset-0 isolate z-overlay bg-scrim/10 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className,
      )}
      {...props}
    />
  );
});

// ── Content ─────────────────────────────────────────────────────────────────

export interface AlertDialogContentProps extends AlertDialogPrimitive.Popup.Props {
  /** Density preset. */
  readonly size?: AlertDialogSize;
  /** Explicit max-width override. */
  readonly width?: AlertDialogWidth;
  /** Escalation tier. */
  readonly severity?: AlertDialogSeverity;
  /** The dialog's copy (e.g. a "Delete users" confirm); anything omitted stays in English. */
  readonly labels?: Partial<AlertDialogLabels> | undefined;
  /** Show a loading spinner on the confirm button and disable both. */
  readonly confirmLoading?: boolean;
  /** Disable the confirm button until the keyword is typed. */
  readonly requireConfirmation?: string;
  /** Controlled keyword input when `requireConfirmation` is set. */
  readonly confirmationValue?: string;
  /** Fires as the typed confirmation changes, when `requireConfirmation` is set. */
  readonly onConfirmationValueChange?: (value: string) => void;
  /** Disable the confirm button until a reason is typed. */
  readonly requireReason?: boolean;
  /** Controlled reason textarea when `requireReason` is set. */
  readonly reasonValue?: string;
  /** Fires as the reason changes, when `requireReason` is set. */
  readonly onReasonValueChange?: (value: string) => void;
  /** Disable the confirm button with a countdown before it can be pressed. */
  readonly delaySeconds?: number;
  /** A key hint shown on the action. Nothing is bound: handle the key yourself. */
  readonly confirmShortcut?: string;
  /** Optional neutral third action slot. */
  readonly thirdAction?: ReactNode;
  /** Desktop button order. */
  readonly actionOrder?: AlertDialogActionOrder;
  /** Mobile button order. */
  readonly stackOrder?: AlertDialogActionOrder;
  /** Header alignment. */
  readonly align?: AlertDialogAlign;
  /** Small table of affected resources. */
  readonly summary?: readonly { readonly label: string; readonly value: string }[];
  /** Undo fallback copy under the description. */
  readonly undoHint?: string;
  /** Fired when the confirm action is activated. */
  readonly onConfirm?: () => void;
  /** Fired when the cancel action is activated. */
  readonly onCancel?: () => void;
  /** "Don't ask again" state callback. */
  readonly onPreferenceChange?: (remembered: boolean) => void;
  /** Controlled preference checkbox when `onPreferenceChange` is set. */
  readonly preferenceRemembered?: boolean;
}

interface AlertDialogActionContextValue {
  /** The content's copy, for a footer or action composed inside it. */
  readonly labels: AlertDialogLabels;
  readonly confirmLoading: boolean;
  readonly confirmDisabled: boolean;
  readonly onConfirm: (() => void) | undefined;
  /**
   * A footer composed with its own buttons announces itself, so the content leaves out its built-in Cancel and
   * action (one row of buttons, never two). Returns the footer's goodbye, run when it unmounts.
   */
  readonly registerComposedFooter: () => () => void;
}

/** Outside a content (a footer rendered on its own), nothing listens: registering is a no-op. */
function noComposedFooterRegistry(): () => void {
  return noComposedFooterGoodbye;
}

function noComposedFooterGoodbye(): void {
  // Nothing was registered, so there is nothing to undo.
}

const AlertDialogActionContext = React.createContext<AlertDialogActionContextValue>({
  labels: DEFAULT_LABELS,
  confirmLoading: false,
  confirmDisabled: false,
  onConfirm: undefined,
  registerComposedFooter: noComposedFooterRegistry,
});

type AlertDialogBodyProps = Pick<
  AlertDialogContentProps,
  | "severity"
  | "labels"
  | "confirmLoading"
  | "requireConfirmation"
  | "confirmationValue"
  | "onConfirmationValueChange"
  | "requireReason"
  | "reasonValue"
  | "onReasonValueChange"
  | "delaySeconds"
  | "confirmShortcut"
  | "thirdAction"
  | "actionOrder"
  | "stackOrder"
  | "align"
  | "summary"
  | "undoHint"
  | "onConfirm"
  | "onCancel"
  | "onPreferenceChange"
  | "preferenceRemembered"
> & { readonly children: ReactNode };

/**
 * What is inside the window. It is its own component because the popup is mounted only while the dialog is open: the
 * countdown starts when the dialog opens, and again each time it reopens, not when the page renders.
 */
function AlertDialogBody({
  severity = "info",
  labels,
  confirmLoading = false,
  requireConfirmation,
  confirmationValue,
  onConfirmationValueChange,
  requireReason = false,
  reasonValue,
  onReasonValueChange,
  delaySeconds,
  confirmShortcut,
  thirdAction,
  actionOrder = "confirm-first",
  stackOrder = "confirm-first",
  align = "center",
  summary,
  undoHint,
  onConfirm,
  onCancel,
  onPreferenceChange,
  preferenceRemembered = false,
  children,
}: AlertDialogBodyProps): React.JSX.Element {
  const resolvedLabels = useUiKitLabels("alertDialog", DEFAULT_LABELS, labels);
  const [remaining, setRemaining] = useState<number>(delaySeconds ?? 0);

  const deadlineRef = useRef<number>(0);
  useEffect(() => {
    if (delaySeconds === undefined || delaySeconds <= 0) {
      return;
    }
    deadlineRef.current = Date.now() + delaySeconds * MS_PER_SECOND;
    const interval = window.setInterval(() => {
      const next = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / MS_PER_SECOND));
      setRemaining(next);
      if (next <= 0) {
        window.clearInterval(interval);
      }
    }, MS_PER_SECOND);
    return (): void => {
      window.clearInterval(interval);
    };
  }, [delaySeconds]);

  const typedKeyword = confirmationValue ?? "";
  const reason = reasonValue ?? "";
  const remembered = preferenceRemembered;

  const keywordConfirmed = requireConfirmation === undefined || typedKeyword === requireConfirmation;
  const reasonConfirmed = !requireReason || reason.trim() !== "";
  const countdownActive = (delaySeconds ?? 0) > 0 && remaining > 0;
  const confirmDisabled = confirmLoading || !keywordConfirmed || !reasonConfirmed || countdownActive;

  const handlePreferenceChange = useCallback(
    (next: boolean): void => {
      onPreferenceChange?.(next);
    },
    [onPreferenceChange],
  );

  const handleKeywordChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>): void => {
      onConfirmationValueChange?.(event.target.value);
    },
    [onConfirmationValueChange],
  );

  const handleReasonChange = useCallback(
    (event: React.ChangeEvent<HTMLTextAreaElement>): void => {
      onReasonValueChange?.(event.target.value);
    },
    [onReasonValueChange],
  );

  // How many footers composed with their own buttons are mounted: while any is, the built-in one stays out.
  const [composedFooters, setComposedFooters] = useState(0);
  const registerComposedFooter = useCallback((): (() => void) => {
    setComposedFooters((count) => count + 1);
    return (): void => {
      setComposedFooters((count) => count - 1);
    };
  }, []);

  const contextValue = useMemo<AlertDialogActionContextValue>(
    () => ({ labels: resolvedLabels, confirmLoading, confirmDisabled, onConfirm, registerComposedFooter }),
    [resolvedLabels, confirmLoading, confirmDisabled, onConfirm, registerComposedFooter],
  );

  // Unique per instance — two open dialogs (or a nested one) must not share ids.
  const fieldIdPrefix = React.useId();
  const confirmationInputId = `${fieldIdPrefix}-confirmation`;
  const reasonInputId = `${fieldIdPrefix}-reason`;

  return (
    // No fixed rows: a row without content would still take its gap, as empty space below the buttons.
    <div className="grid min-w-0 gap-4">
      <div className="contents">
        <AlertDialogActionContext.Provider value={contextValue}>
          {/* Header */}
          <div
            data-slot="alert-dialog-header"
            className={cn("grid gap-1.5", align === "center" ? "place-items-center text-center" : "place-items-start text-start")}
          >
            {children}
          </div>

          {/* Guards + summary + undo hint */}
          <div data-slot="alert-dialog-guards" className="space-y-3 empty:hidden">
            {requireConfirmation !== undefined ? (
              <label data-slot="alert-dialog-confirmation" className="block space-y-1.5 text-start text-sm">
                <span className="text-muted-foreground">
                  {resolvedLabels.typeKeywordBefore} <Kbd>{requireConfirmation}</Kbd> {resolvedLabels.typeKeywordAfter}
                </span>
                <input
                  type="text"
                  name="alert-dialog-confirmation-input"
                  id={confirmationInputId}
                  value={typedKeyword}
                  onChange={handleKeywordChange}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                  autoComplete="off"
                />
              </label>
            ) : null}
            {requireReason ? (
              <div data-slot="alert-dialog-reason" className="space-y-1.5 text-start">
                <label htmlFor={reasonInputId} className="text-sm text-muted-foreground">
                  {resolvedLabels.reasonLabel}
                </label>
                <Textarea
                  id={reasonInputId}
                  value={reason}
                  onChange={handleReasonChange}
                  placeholder={resolvedLabels.reasonPlaceholder}
                  rows={2}
                />
              </div>
            ) : null}
            {summary !== undefined && summary.length > 0 ? (
              <div data-slot="alert-dialog-summary" className="overflow-hidden rounded-md border border-border">
                <table className="w-full text-start text-sm">
                  <tbody>
                    {summary.map((row) => (
                      <tr key={row.label} className="border-b border-border last:border-b-0">
                        <th scope="row" className="bg-muted/40 px-3 py-2 text-start font-medium text-muted-foreground">
                          {row.label}
                        </th>
                        <td className="px-3 py-2 text-foreground tabular-nums">{row.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            {undoHint !== undefined ? (
              <p data-slot="alert-dialog-undo-hint" className="text-xs text-muted-foreground">
                {undoHint}
              </p>
            ) : null}
            {onPreferenceChange !== undefined ? (
              <label
                data-slot="alert-dialog-preference"
                className="flex items-center gap-2 text-start text-sm text-muted-foreground"
              >
                <Checkbox checked={remembered} onCheckedChange={handlePreferenceChange} />
                {resolvedLabels.dontAskAgain}
              </label>
            ) : null}
          </div>

          {/* Footer: the built-in one, unless the dialog composes its own buttons */}
          {composedFooters > 0 ? null : (
            <AlertDialogFooter
              actionOrder={actionOrder}
              stackOrder={stackOrder}
              confirmShortcut={confirmShortcut}
              confirmLoading={confirmLoading}
              loadingLabel={resolvedLabels.loading}
              confirmLabel={resolvedLabels.confirm}
              cancelLabel={resolvedLabels.cancel}
              countdownLabel={countdownActive ? String(remaining) : undefined}
              thirdAction={thirdAction}
              onConfirm={onConfirm}
              onCancel={onCancel}
              severity={severity}
            />
          )}
        </AlertDialogActionContext.Provider>
      </div>
    </div>
  );
}

/** The dialog's window, with `severity` styling and the options real confirmations need: typed confirmation, a required reason, a countdown, a third action, an undo hint and a remembered choice. */
const AlertDialogContent = React.forwardRef<HTMLDivElement, AlertDialogContentProps>(function AlertDialogContent(
  {
    className,
    size = "default",
    width,

    severity,
    labels,
    confirmLoading,
    requireConfirmation,
    confirmationValue,
    onConfirmationValueChange,
    requireReason,
    reasonValue,
    onReasonValueChange,
    delaySeconds,
    confirmShortcut,
    thirdAction,
    actionOrder,
    stackOrder,
    align,
    summary,
    undoHint,
    onConfirm,
    onCancel,
    onPreferenceChange,
    preferenceRemembered,
    children,
    ...props
  },
  ref,
): React.JSX.Element {
  return (
    <AlertDialogPortal>
      <AlertDialogOverlay />
      <AlertDialogPrimitive.Popup
        ref={ref}
        data-slot="alert-dialog-content"
        className={cn(resolveContentVariants(size, width), className)}
        {...props}
      >
        <AlertDialogBody
          severity={severity}
          labels={labels}
          confirmLoading={confirmLoading}
          requireConfirmation={requireConfirmation}
          confirmationValue={confirmationValue}
          onConfirmationValueChange={onConfirmationValueChange}
          requireReason={requireReason}
          reasonValue={reasonValue}
          onReasonValueChange={onReasonValueChange}
          delaySeconds={delaySeconds}
          confirmShortcut={confirmShortcut}
          thirdAction={thirdAction}
          actionOrder={actionOrder}
          stackOrder={stackOrder}
          align={align}
          summary={summary}
          undoHint={undoHint}
          onConfirm={onConfirm}
          onCancel={onCancel}
          onPreferenceChange={onPreferenceChange}
          preferenceRemembered={preferenceRemembered}
        >
          {children}
        </AlertDialogBody>
      </AlertDialogPrimitive.Popup>
    </AlertDialogPortal>
  );
});

// ── Header sub-parts ────────────────────────────────────────────────────────

export interface AlertDialogHeaderProps extends React.ComponentProps<"div"> {
  /** Center or start-aligned header. */
  readonly align?: AlertDialogAlign;
}

/** Groups the media, the title and the description. */
const AlertDialogHeader = React.forwardRef<HTMLDivElement, AlertDialogHeaderProps>(function AlertDialogHeader(
  { className, align = "center", ...props },
  ref,
): React.JSX.Element {
  return (
    <div
      ref={ref}
      data-slot="alert-dialog-header"
      className={cn(
        "grid grid-rows-[auto_1fr] gap-1.5 has-data-[slot=alert-dialog-media]:grid-rows-[auto_auto_1fr] has-data-[slot=alert-dialog-media]:gap-x-6",
        align === "center" ? "place-items-center text-center" : "place-items-start text-start",
        className,
      )}
      {...props}
    />
  );
});

export interface AlertDialogMediaProps extends React.ComponentProps<"div"> {
  /** Icon-tile tone. */
  readonly severity?: AlertDialogSeverity;
}

/** An icon (or other media) tinted by `severity`, above or beside the title. */
const AlertDialogMedia = React.forwardRef<HTMLDivElement, AlertDialogMediaProps>(function AlertDialogMedia(
  { className, severity = "info", ...props },
  ref,
): React.JSX.Element {
  return (
    <div ref={ref} data-slot="alert-dialog-media" className={cn(alertDialogMediaVariants({ severity }), className)} {...props} />
  );
});

/** Names the dialog: the question being asked. */
const AlertDialogTitle = React.forwardRef<HTMLHeadingElement, AlertDialogPrimitive.Title.Props>(function AlertDialogTitle(
  { className, ...props },
  ref,
): React.JSX.Element {
  return (
    <AlertDialogPrimitive.Title
      ref={ref}
      data-slot="alert-dialog-title"
      className={cn(
        "font-heading text-lg font-medium [&_svg]:inline [&_svg]:align-[calc(--spacing(0.75)*-1)] [&_svg:not([class*='size-'])]:size-5",
        className,
      )}
      {...props}
    />
  );
});

/** Explains the consequence of the action; read with the title. */
const AlertDialogDescription = React.forwardRef<HTMLParagraphElement, AlertDialogPrimitive.Description.Props>(
  function AlertDialogDescription({ className, ...props }, ref): React.JSX.Element {
    return (
      <AlertDialogPrimitive.Description
        ref={ref}
        data-slot="alert-dialog-description"
        className={cn(
          "text-sm text-balance text-muted-foreground md:text-pretty [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground",
          className,
        )}
        {...props}
      />
    );
  },
);

// ── Footer ──────────────────────────────────────────────────────────────────

export interface AlertDialogFooterProps extends React.ComponentProps<"div"> {
  /** Which button comes first on wide screens: `confirm-first` or `cancel-first`. */
  readonly actionOrder?: AlertDialogActionOrder | undefined;
  /** Which button comes first when the buttons stack on narrow screens. */
  readonly stackOrder?: AlertDialogActionOrder | undefined;
  /** A key hint shown on the action. Nothing is bound: handle the key yourself. */
  readonly confirmShortcut?: string | undefined;
  /** Shows a spinner on the action and disables it while the confirmed work runs. */
  readonly confirmLoading?: boolean | undefined;
  /** Overrides `labels.loading`. */
  readonly loadingLabel?: string | undefined;
  /** Overrides `labels.confirm`. */
  readonly confirmLabel?: string | undefined;
  /** Overrides `labels.cancel`. */
  readonly cancelLabel?: string | undefined;
  /** The text shown on the action while a countdown keeps it disabled. */
  readonly countdownLabel?: string | undefined;
  /** A third button between Cancel and the action, such as "Save and close". */
  readonly thirdAction?: ReactNode | undefined;
  /** Runs when the action is pressed. */
  readonly onConfirm?: (() => void) | undefined;
  /** Runs when Cancel is pressed. */
  readonly onCancel?: (() => void) | undefined;
  /** The action's tone: `info`, `warning` or `critical`. */
  readonly severity?: AlertDialogSeverity | undefined;
}

/** The row of buttons. Renders Cancel and the action from props, or your own children; `actionOrder` sets which comes first. */
const AlertDialogFooter = React.forwardRef<HTMLDivElement, AlertDialogFooterProps>(function AlertDialogFooter(
  {
    className,
    actionOrder = "confirm-first",
    stackOrder = "confirm-first",
    confirmShortcut,
    confirmLoading = false,
    loadingLabel,
    confirmLabel,
    cancelLabel,
    countdownLabel,
    thirdAction,
    onConfirm,
    onCancel,
    severity = "info",
    children,
    ...props
  },
  ref,
): React.JSX.Element {
  const context = React.useContext(AlertDialogActionContext);
  const { labels } = context;
  const isConfirmDisabled = context.confirmDisabled;
  // Composed with its own buttons: show those, and keep the content's built-in row out.
  const isComposed = children !== undefined && children !== null;
  const { registerComposedFooter } = context;
  useLayoutEffect(
    (): (() => void) | undefined => (isComposed ? registerComposedFooter() : undefined),
    [isComposed, registerComposedFooter],
  );

  return (
    <div
      ref={ref}
      data-slot="alert-dialog-footer"
      className={cn(
        "flex w-full items-center justify-end gap-2",
        // Mobile: primary-first stacking by default, `stackOrder` flips it.
        stackOrder === "confirm-first" ? "flex-col-reverse sm:flex-row" : "flex-col sm:flex-row",
        className,
      )}
      {...props}
    >
      {isComposed ? (
        children
      ) : (
        <>
          {thirdAction}
          <AlertDialogCancel onCancel={onCancel}>{cancelLabel ?? labels.cancel}</AlertDialogCancel>
          <AlertDialogAction
            confirmLoading={confirmLoading}
            loadingLabel={loadingLabel}
            confirmLabel={confirmLabel}
            confirmShortcut={confirmShortcut}
            countdownLabel={countdownLabel}
            onConfirm={onConfirm}
            disabled={isConfirmDisabled}
            severity={severity}
            className={cn(actionOrder === "cancel-first" && "order-first sm:order-0")}
          />
        </>
      )}
    </div>
  );
});

// ── Action ────────────────────────

export interface AlertDialogActionProps extends React.ComponentProps<typeof Button> {
  /** Shows a spinner on the action and disables it while the confirmed work runs. */
  readonly confirmLoading?: boolean | undefined;
  /** Overrides `labels.loading`. */
  readonly loadingLabel?: string | undefined;
  /** Overrides `labels.confirm`. */
  readonly confirmLabel?: string | undefined;
  /** A key hint shown on the action. Nothing is bound: handle the key yourself. */
  readonly confirmShortcut?: string | undefined;
  /** The text shown on the action while a countdown keeps it disabled. */
  readonly countdownLabel?: string | undefined;
  /** Runs when the action is pressed. */
  readonly onConfirm?: (() => void) | undefined;
  /** The action's tone: `info`, `warning` or `critical`. */
  readonly severity?: AlertDialogSeverity | undefined;
}

/** The confirming button. Runs `onConfirm`; with `confirmLoading` it shows a spinner and stays disabled until you close the dialog. */
const AlertDialogAction = React.forwardRef<HTMLButtonElement, AlertDialogActionProps>(function AlertDialogAction(
  {
    className,
    confirmLoading = false,
    loadingLabel,
    confirmLabel,
    confirmShortcut,
    countdownLabel,
    onConfirm,
    severity = "info",
    disabled,
    onClick,
    children,
    ...props
  },
  ref,
): React.JSX.Element {
  const context = React.useContext(AlertDialogActionContext);
  const { labels } = context;
  // `confirmLoading` defaults to `false` (so `||` is fine), while `disabled` is
  // `boolean | undefined` from the caller — `??` is the safer merge there.
  const effectiveLoading = confirmLoading || context.confirmLoading;
  const effectiveDisabled = disabled ?? context.confirmDisabled;

  // Button is a base-ui wrapper — its event handlers receive `BaseUIEvent`
  // (native event + preventBaseUIHandler), not a plain React.MouseEvent.
  const handleClick = useCallback(
    (event: BaseUIEvent<React.MouseEvent<HTMLButtonElement>>): void => {
      onConfirm?.();
      onClick?.(event);
    },
    [onConfirm, onClick],
  );

  const buttonContent = effectiveLoading ? (
    <span className="inline-flex items-center gap-1.5">
      <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
      {loadingLabel ?? labels.loading}
    </span>
  ) : (
    <>
      {children ?? confirmLabel ?? labels.confirm}
      {countdownLabel !== undefined ? (
        <span data-slot="alert-dialog-countdown" className="text-current/70 tabular-nums">
          ({countdownLabel})
        </span>
      ) : null}
      {confirmShortcut !== undefined ? (
        <span className="hidden sm:inline-flex">
          <Kbd>{confirmShortcut}</Kbd>
        </span>
      ) : null}
    </>
  );

  return (
    <Button
      ref={ref}
      data-slot="alert-dialog-action"
      variant={SEVERITY_CONFIRM_VARIANTS[severity]}
      onClick={handleClick}
      disabled={effectiveDisabled || effectiveLoading}
      className={className}
      {...props}
    >
      {buttonContent}
    </Button>
  );
});

// ── Cancel ──────────────────────────────────────────────────────────────────

// NOTE: must be a `type` alias — TS 6.0.3 removed `interface X extends A & B`
// (intersections in heritage clauses). Type aliases still allow intersections.
export type AlertDialogCancelProps = AlertDialogPrimitive.Close.Props &
  React.ComponentProps<typeof Button> & {
    /** Runs when Cancel is pressed, before the dialog closes. */
    readonly onCancel?: (() => void) | undefined;
  };

/** The cancelling button. Runs `onCancel` and closes the dialog. */
const AlertDialogCancel = React.forwardRef<HTMLButtonElement, AlertDialogCancelProps>(function AlertDialogCancel(
  { className, variant = "outline", size = "default", onCancel, onClick, children, ...props },
  ref,
): React.JSX.Element {
  const handleClick = useCallback(
    (event: BaseUIEvent<React.MouseEvent<HTMLButtonElement>>): void => {
      onCancel?.();
      onClick?.(event);
    },
    [onCancel, onClick],
  );
  const renderButton = useMemo<React.JSX.Element>(() => <Button variant={variant} size={size} />, [variant, size]);

  return (
    <AlertDialogPrimitive.Close
      ref={ref}
      data-slot="alert-dialog-cancel"
      onClick={handleClick}
      className={className}
      render={renderButton}
      {...props}
    >
      {children}
    </AlertDialogPrimitive.Close>
  );
});

export {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogTitle,
  AlertDialogTrigger,
  alertDialogActionOrderSchema,
  alertDialogContentVariants,
  alertDialogMediaVariants,
  alertDialogAlignSchema,
  alertDialogSeveritySchema,
  alertDialogSizeSchema,
  alertDialogWidthSchema,
  type AlertDialogActionOrder,
  type AlertDialogAlign,
  type AlertDialogSeverity,
  type AlertDialogSize,
  type AlertDialogWidth,
};
