import type { DataTableLabels, FileTypeLabels, TableEngineLabels } from "@repo/ui-kit-logic";
/**
 * The UI kit's copy contract: every user-facing string a kit component renders
 * or announces, grouped by component family. The kit itself contains no copy —
 * an app supplies one complete `UiKitLabels` (one per language) through
 * `UiKitLabelsProvider`, and components read their family with
 * `useUiKitLabels`. A component's own `labels` prop overrides individual
 * strings for one usage (e.g. a dialog's "Delete users" confirm button).
 *
 * Adding a kit component with copy = add its family here; TypeScript then
 * requires every language's label set to supply it.
 */
import type { AccordionLabels } from "@repo/ui/components/accordion-context";
import type { AlertDialogLabels } from "@repo/ui/components/alert-dialog";
import type { AutocompleteLabels } from "@repo/ui/components/autocomplete";
import type { CascaderLabels } from "@repo/ui/components/cascader/cascader-types";
import type { CodeBlockLabels } from "@repo/ui/components/code-block/code-block";
import type { ColorPickerLabels } from "@repo/ui/components/color-picker-context";
import type { ComboboxLabels } from "@repo/ui/components/combobox-context";
import type { DataTableCellLabels } from "@repo/ui/components/data-table-cells/shared/cell-labels";
import type { DatePickerLabels } from "@repo/ui/components/date-picker";
import type { DateSelectorLabels } from "@repo/ui/components/date-selector";
import type { DiagramLabels } from "@repo/ui/components/diagram";
import type { EmojiPickerLabels } from "@repo/ui/components/emoji-picker";
import type { EventCalendarLabels } from "@repo/ui/components/event-calendar/event-calendar-i18n";
import type { FilterOperatorLabels } from "@repo/ui/components/filters/filters-operators";
import type { FilterLabels } from "@repo/ui/components/filters/filters-types";
import type { GanttLabels } from "@repo/ui/components/gantt/gantt-i18n";
import type { ImageCropperLabels } from "@repo/ui/components/image-cropper";
import type { ImageResizerLabels } from "@repo/ui/components/image-resizer";
import type { KanbanLabels } from "@repo/ui/components/kanban";
import type { KpiDirectionLabels } from "@repo/ui/components/kpi-stat-card";
import type { ListPagerLabels } from "@repo/ui/components/list-pager";
import type { NumberFieldLabels } from "@repo/ui/components/number-field";
import type { PasswordInputLabels } from "@repo/ui/components/password-input";
import type { PasswordStrengthMeterLabels } from "@repo/ui/components/password-strength-meter";
import type { PdfViewerLabels } from "@repo/ui/components/pdf-viewer";
import type { PhoneInputLabels } from "@repo/ui/components/phone-input";
import type { QuestionnaireLabels } from "@repo/ui/components/questionnaire";
import type { RatingLabels } from "@repo/ui/components/rating";
import type { SelectLabels } from "@repo/ui/components/select-context";
import type { SignaturePadLabels } from "@repo/ui/components/signature-pad";
import type { SkeletonRegionLabels } from "@repo/ui/components/skeleton-region";
import type { SortableLabels } from "@repo/ui/components/sortable";
import type { TimePickerLabels } from "@repo/ui/components/time-picker";
import type { TimeSeriesChartLabels } from "@repo/ui/components/time-series-chart";
import type { ToastLabels } from "@repo/ui/components/toast";
import type { FileUploadLabels } from "@repo/ui/hooks/use-file-upload";
import type { DataGridLabels } from "@repo/ui/internal/data-grid/grid-labels";

import type { BreadcrumbTrailLabels, CarouselLabels } from "../navigation/labels";
import type { SidebarLabels } from "../sidebar/labels";
import type { PaginationLabels } from "./pagination-labels";

export type { PaginationLabels };

export interface BreadcrumbLabels {
  /** Accessible name of the breadcrumb `<nav>` landmark. */
  readonly ariaLabel: string;
  /** Screen-reader text of the collapsed-items ellipsis. */
  readonly ellipsis: string;
}

export interface DialogLabels {
  /** Accessible name of the close button. */
  readonly close: string;
}

export interface SheetLabels {
  /** Accessible name of the close button. */
  readonly close: string;
}

export interface ScrollToTopLabels {
  /** Accessible name of the button. */
  readonly label: string;
}

export interface UiKitLabels {
  readonly accordion: AccordionLabels;
  readonly alertDialog: AlertDialogLabels;
  readonly breadcrumb: BreadcrumbLabels;
  readonly breadcrumbTrail: BreadcrumbTrailLabels;
  readonly carousel: CarouselLabels;
  readonly cascader: CascaderLabels;
  readonly codeBlock: CodeBlockLabels;
  readonly colorPicker: ColorPickerLabels;
  readonly combobox: ComboboxLabels;
  readonly dataTable: DataTableLabels;
  /** The data table cell renderers: placeholders, copy, and the accessible names of in-cell charts. */
  readonly dataTableCells: DataTableCellLabels;
  /** The data grid behind `DataTable` and `Spreadsheet`: its core copy and each feature's. */
  readonly dataGrid: DataGridLabels;
  readonly datePicker: DatePickerLabels;
  readonly dateSelector: DateSelectorLabels;
  readonly diagram: DiagramLabels;
  readonly imageCropper: ImageCropperLabels;
  readonly imageResizer: ImageResizerLabels;
  readonly dialog: DialogLabels;
  readonly gantt: GanttLabels;
  readonly eventCalendar: EventCalendarLabels;
  readonly emojiPicker: EmojiPickerLabels;
  readonly kpiDirection: KpiDirectionLabels;
  readonly listPager: ListPagerLabels;
  readonly pagination: PaginationLabels;
  readonly passwordInput: PasswordInputLabels;
  readonly passwordStrengthMeter: PasswordStrengthMeterLabels;
  readonly scrollToTop: ScrollToTopLabels;
  readonly select: SelectLabels;
  readonly sheet: SheetLabels;
  readonly sidebar: SidebarLabels;
  readonly skeletonRegion: SkeletonRegionLabels;
  readonly timePicker: TimePickerLabels;
  readonly timeSeriesChart: TimeSeriesChartLabels;
  readonly toast: ToastLabels;
  readonly autocomplete: AutocompleteLabels;
  readonly numberField: NumberFieldLabels;
  readonly pdfViewer: PdfViewerLabels;
  readonly phoneInput: PhoneInputLabels;
  readonly rating: RatingLabels;
  readonly fileType: FileTypeLabels;
  readonly kanban: KanbanLabels;
  readonly signaturePad: SignaturePadLabels;
  readonly sortable: SortableLabels;
  /** The copy `DataTable` and `Spreadsheet` share: column menus, row affordances, the pager and the selection bar. */
  readonly tableEngine: TableEngineLabels;
  readonly filters: FilterLabels;
  readonly filterOperators: FilterOperatorLabels;
  readonly questionnaire: QuestionnaireLabels;
  readonly fileUpload: FileUploadLabels;
}

/** One component family's copy. */
export type UiKitLabelFamily = keyof UiKitLabels;

/** A per-usage override of some of a family's strings. */
export type UiKitLabelsOverride<Family extends UiKitLabelFamily> = Partial<UiKitLabels[Family]>;
