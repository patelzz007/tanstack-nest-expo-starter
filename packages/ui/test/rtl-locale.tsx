// A test-only right-to-left locale (#51, Phase 0 answer 54). None of the kit's four packs (en, ms, zh-Hans, ta) reads
// right to left, so the grid's mirroring is tested on a page that does: `dir="rtl"`, a private-use language tag, and
// the English pack's words through the provider. Direction is the page's, never a pack's, so the words do not matter
// for what mirrors; the provider is there so the grid reads its words as it would in a real right-to-left language.

import { UiKitLabelsProvider } from "@repo/ui/components/ui-kit-labels-provider";
import { UI_KIT_LABELS_EN } from "@repo/ui/lib/labels/en";
import type * as React from "react";

/** The test locale's language tag: Arabic, marked private use so no one mistakes it for a shipped language. */
export const TEST_RTL_LANG = "ar-x-test";

/** `children` on a right-to-left page of the test locale. */
export function InTestRtlLocale({ children }: { readonly children: React.ReactNode }): React.JSX.Element {
  return (
    <UiKitLabelsProvider labels={UI_KIT_LABELS_EN}>
      <div dir="rtl" lang={TEST_RTL_LANG}>
        {children}
      </div>
    </UiKitLabelsProvider>
  );
}
