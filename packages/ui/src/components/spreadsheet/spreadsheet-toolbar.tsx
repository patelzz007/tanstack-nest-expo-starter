"use client";

// The Spreadsheet's toolbar: undo and redo, cut, copy and paste through the Clipboard API port, fill down and right,
// and the format menu. Only the active features show their buttons. Each button names its shortcut in
// `aria-keyshortcuts`, Cmd on macOS and Ctrl elsewhere (answer 51).

import type { ColumnFormat, GridPlatform, NegativeStyle } from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import {
  ArrowDownToLineIcon,
  ArrowRightToLineIcon,
  ClipboardPasteIcon,
  CopyIcon,
  Redo2Icon,
  ScissorsIcon,
  Undo2Icon,
  WholeWordIcon,
} from "lucide-react";
import * as React from "react";

import type { SpreadsheetCapabilities } from "../../internal/data-grid/features/spreadsheet/spreadsheet-features";
import {
  SPREADSHEET_FORMAT_KINDS,
  SPREADSHEET_NEGATIVE_STYLES,
  spreadsheetFormat,
  withNegativeStyle,
  type SpreadsheetFormatKind,
} from "../../internal/data-grid/features/spreadsheet/spreadsheet-formats";
import type { SpreadsheetLabels } from "../../internal/data-grid/features/spreadsheet/spreadsheet-labels";
import type { SpreadsheetController } from "../../internal/data-grid/features/spreadsheet/use-spreadsheet-controller";

/** What the toolbar needs. */
export interface SpreadsheetToolbarProps {
  readonly controller: SpreadsheetController;
  readonly capabilities: SpreadsheetCapabilities;
  readonly labels: SpreadsheetLabels;
  readonly platform: GridPlatform;
  /** The active cell's format, which a negative style changes. */
  readonly activeFormat: ColumnFormat | null;
}

/** How a menu choice reads. */
function formatLabel(labels: SpreadsheetLabels, kind: SpreadsheetFormatKind): string {
  switch (kind) {
    case "general":
      return labels.formatGeneral;
    case "number":
      return labels.formatNumber;
    case "currency":
      return labels.formatCurrency;
    case "percent":
      return labels.formatPercent;
    case "date":
      return labels.formatDate;
  }
}

const NEGATIVE_SAMPLE: Readonly<Record<NegativeStyle, string>> = {
  minus: "-1,234.10",
  parentheses: "(1,234.10)",
  tone: "-1,234.10",
};

/** One icon button with its name and shortcut. */
function ToolButton(props: {
  readonly label: string;
  readonly keys: string;
  readonly disabled?: boolean | undefined;
  readonly onClick: () => void;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={props.label}
      aria-keyshortcuts={props.keys}
      title={props.label}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      {props.children}
    </Button>
  );
}

/** The Spreadsheet's toolbar. */
export function SpreadsheetToolbar(props: SpreadsheetToolbarProps): React.JSX.Element {
  const { controller, capabilities, labels, platform, activeFormat } = props;
  const modifier = platform === "mac" ? "Meta" : "Control";
  const currency = capabilities.formatting?.currency ?? "USD";
  return (
    <div role="group" aria-label={labels.toolbar} className="flex flex-wrap items-center gap-1">
      {capabilities.history === null ? null : (
        <>
          <ToolButton label={labels.undo} keys={`${modifier}+Z`} disabled={!controller.canUndo} onClick={controller.undo}>
            <Undo2Icon aria-hidden="true" />
          </ToolButton>
          <ToolButton
            label={labels.redo}
            keys={platform === "mac" ? "Meta+Shift+Z" : "Control+Y"}
            disabled={!controller.canRedo}
            onClick={controller.redo}
          >
            <Redo2Icon aria-hidden="true" />
          </ToolButton>
        </>
      )}
      {capabilities.clipboard === null ? null : (
        <>
          <ToolButton label={labels.cut} keys={`${modifier}+X`} onClick={() => void controller.copyToClipboard(true)}>
            <ScissorsIcon aria-hidden="true" />
          </ToolButton>
          <ToolButton label={labels.copy} keys={`${modifier}+C`} onClick={() => void controller.copyToClipboard(false)}>
            <CopyIcon aria-hidden="true" />
          </ToolButton>
          <ToolButton label={labels.paste} keys={`${modifier}+V`} onClick={() => void controller.pasteFromClipboard()}>
            <ClipboardPasteIcon aria-hidden="true" />
          </ToolButton>
        </>
      )}
      {capabilities.fill ? (
        <>
          <ToolButton label={labels.fillDown} keys={`${modifier}+D`} onClick={() => controller.fill("down")}>
            <ArrowDownToLineIcon aria-hidden="true" />
          </ToolButton>
          <ToolButton label={labels.fillRight} keys={`${modifier}+R`} onClick={() => controller.fill("right")}>
            <ArrowRightToLineIcon aria-hidden="true" />
          </ToolButton>
        </>
      ) : null}
      {capabilities.formatting === null ? null : (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="sm" />}>
            <WholeWordIcon aria-hidden="true" />
            {labels.format}
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-56">
            <DropdownMenuGroup>
              {SPREADSHEET_FORMAT_KINDS.map((kind) => (
                <DropdownMenuItem key={kind} onClick={() => controller.setFormat(spreadsheetFormat(kind, currency))}>
                  {formatLabel(labels, kind)}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>{labels.negativeNumbers}</DropdownMenuLabel>
              {SPREADSHEET_NEGATIVE_STYLES.map((negative) => (
                <DropdownMenuItem
                  key={negative}
                  aria-label={
                    negative === "tone" ? `${NEGATIVE_SAMPLE[negative]} ${labels.negativeRed}` : NEGATIVE_SAMPLE[negative]
                  }
                  className={negative === "tone" ? "text-destructive" : undefined}
                  onClick={() => controller.setFormat(withNegativeStyle(activeFormat, negative))}
                >
                  {NEGATIVE_SAMPLE[negative]}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
