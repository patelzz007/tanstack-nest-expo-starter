// The filter bar's i18n rules: shared with the native kit (@repo/ui-kit-logic `filters`), re-exported for the
// web kit's modules and consumers.

import {
  buildFilterLabels,
  FILTER_MESSAGES_EN,
  FILTER_OPERATOR_LABELS_EN,
  formatMessage,
  type FilterLabels,
  type FilterOperatorLabels,
} from "@repo/ui-kit-logic";

export { filterIssueLabel, stepPlaceholder } from "@repo/ui-kit-logic";

/** The filter bar's English copy; `<Filters labels>` overrides it key by key. */
export const DEFAULT_FILTER_LABELS: FilterLabels = buildFilterLabels(FILTER_MESSAGES_EN, (message, values): string =>
  formatMessage("en", message, values),
);

/** The English operator wording; `<Filters operatorLabels>` overrides it key by key. */
export const DEFAULT_FILTER_OPERATOR_LABELS: FilterOperatorLabels = FILTER_OPERATOR_LABELS_EN;
