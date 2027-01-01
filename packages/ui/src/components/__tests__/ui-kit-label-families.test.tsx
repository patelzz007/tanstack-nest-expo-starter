import { AlertDialog, AlertDialogContent, AlertDialogTitle } from "@repo/ui/components/alert-dialog";
import { Breadcrumb, BreadcrumbEllipsis } from "@repo/ui/components/breadcrumb";
import { Combobox, ComboboxInput } from "@repo/ui/components/combobox";
import { Dialog, DialogContent, DialogTitle } from "@repo/ui/components/dialog";
import { ListPager } from "@repo/ui/components/list-pager";
import { Pagination } from "@repo/ui/components/pagination";
import { PasswordInput } from "@repo/ui/components/password-input";
import { PasswordStrengthMeter } from "@repo/ui/components/password-strength-meter";
import { ScrollToTop } from "@repo/ui/components/scroll-to-top";
import { Sheet, SheetContent, SheetTitle } from "@repo/ui/components/sheet";
import { SkeletonRegion } from "@repo/ui/components/skeleton-region";
import { createToastManager, Toaster } from "@repo/ui/components/toast";
import { UiKitLabelsProvider } from "@repo/ui/components/ui-kit-labels-provider";
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels/all-language-packs";
import { UI_KIT_LABELS_EN } from "@repo/ui/lib/labels/en";
import type { UiKitLabels } from "@repo/ui/lib/labels/ui-kit-labels";
import { cleanup, render } from "@testing-library/react";
import type * as React from "react";

interface FamilyCase {
  readonly name: string;
  readonly element: () => React.JSX.Element;
  /** A string of the family the component shows or names itself with. */
  readonly text: (labels: UiKitLabels) => string;
}

function noop(): void {
  return;
}

const CASES: readonly FamilyCase[] = [
  {
    name: "alertDialog",
    element: () => (
      <AlertDialog open>
        <AlertDialogContent>
          <AlertDialogTitle>Delete</AlertDialogTitle>
        </AlertDialogContent>
      </AlertDialog>
    ),
    text: (labels) => labels.alertDialog.confirm,
  },
  {
    name: "breadcrumb",
    element: () => (
      <Breadcrumb>
        <BreadcrumbEllipsis />
      </Breadcrumb>
    ),
    text: (labels) => labels.breadcrumb.ellipsis,
  },
  {
    name: "combobox",
    element: () => (
      <Combobox>
        <ComboboxInput />
      </Combobox>
    ),
    text: (labels) => labels.combobox.openOptions,
  },
  {
    name: "dialog",
    element: () => (
      <Dialog open>
        <DialogContent>
          <DialogTitle>Details</DialogTitle>
        </DialogContent>
      </Dialog>
    ),
    text: (labels) => labels.dialog.close,
  },
  {
    name: "listPager",
    element: () => <ListPager page={1} totalPages={3} hasPrevious={false} hasNext onPrevious={noop} onNext={noop} />,
    text: (labels) => labels.listPager.previous,
  },
  { name: "pagination", element: () => <Pagination />, text: (labels) => labels.pagination.ariaLabel },
  { name: "passwordInput", element: () => <PasswordInput />, text: (labels) => labels.passwordInput.show },
  {
    name: "passwordStrengthMeter",
    element: () => <PasswordStrengthMeter score={2} label="Fair" percent={50} />,
    text: (labels) => labels.passwordStrengthMeter.title,
  },
  { name: "scrollToTop", element: () => <ScrollToTop />, text: (labels) => labels.scrollToTop.label },
  {
    name: "sheet",
    element: () => (
      <Sheet open>
        <SheetContent>
          <SheetTitle>Filters</SheetTitle>
        </SheetContent>
      </Sheet>
    ),
    text: (labels) => labels.sheet.close,
  },
  {
    name: "skeletonRegion",
    element: () => (
      <SkeletonRegion>
        <span />
      </SkeletonRegion>
    ),
    text: (labels) => labels.skeletonRegion.loading,
  },
  { name: "toast", element: () => <Toaster toastManager={createToastManager()} />, text: (labels) => labels.toast.viewport },
];

/** Everything a reader or assistive technology is told: the text, and the accessible names. */
function spoken(): string {
  const names = [...document.body.querySelectorAll("[aria-label]")].map((element) => element.getAttribute("aria-label"));
  return [document.body.textContent, ...names].join("|");
}

/** Every `.ts(x)` source of the package, as text, without the tests: a test that reads a family must not stand in for a component. */
const SOURCES = import.meta.glob<string>(["../../{components,internal,hooks}/**/*.{ts,tsx}", "!**/__tests__/**"], {
  eager: true,
  query: "?raw",
  import: "default",
});

describe("components read their label family", () => {
  describe.each(CASES)("$name", ({ element, text }) => {
    it("reads it from the provider", (): void => {
      render(<UiKitLabelsProvider labels={UI_KIT_LANGUAGE_PACKS.ms}>{element()}</UiKitLabelsProvider>);

      expect(spoken()).toContain(text(UI_KIT_LANGUAGE_PACKS.ms));
    });

    it("reads the same in English with the pack as without a provider", (): void => {
      render(element());
      const withoutProvider = spoken();
      cleanup();
      render(<UiKitLabelsProvider labels={UI_KIT_LABELS_EN}>{element()}</UiKitLabelsProvider>);

      expect(spoken()).toContain(text(UI_KIT_LABELS_EN));
      expect(withoutProvider).toContain(text(UI_KIT_LABELS_EN));
    });
  });

  it("leaves no family of the catalogue unread", (): void => {
    const sources = Object.values(SOURCES).join("\n");
    const unread = Object.keys(UI_KIT_LABELS_EN).filter(
      (family): boolean => !new RegExp(`useUiKitLabel(?:s|Family)\\(\\s*"${family}"`).test(sources),
    );

    expect(unread).toStrictEqual([]);
  });
});
