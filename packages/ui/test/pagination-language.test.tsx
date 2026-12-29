import { Pagination, PaginationEllipsis, PaginationNext, PaginationPrevious } from "@repo/ui/components/pagination";
import { UiKitLanguageProvider } from "@repo/ui/components/ui-kit-labels-provider";
import { loadUiKitLanguagePack } from "@repo/ui/lib/labels/language-packs";
import { act, cleanup, render, screen } from "@testing-library/react";
import { Suspense } from "react";
import { afterEach, describe, expect, it } from "vite-plus/test";

afterEach((): void => {
  cleanup();
});

describe("Pagination in another language", () => {
  it("names its controls and ellipsis in the provider's language", async () => {
    // The pack loads on demand, and React retries the suspended tree inside `act`.
    await act(async (): Promise<void> => {
      render(
        <Suspense fallback={null}>
          <UiKitLanguageProvider language="ms">
            <Pagination>
              <PaginationPrevious href="?page=1" />
              <PaginationEllipsis />
              <PaginationNext href="?page=3" />
            </Pagination>
          </UiKitLanguageProvider>
        </Suspense>,
      );

      await loadUiKitLanguagePack("ms");
    });

    expect(screen.getByRole("link", { name: "Pergi ke halaman sebelumnya" }).textContent).toBe("Sebelumnya");
    expect(screen.getByRole("link", { name: "Pergi ke halaman seterusnya" }).textContent).toBe("Seterusnya");
    expect(screen.getByText("Lebih banyak halaman")).toBeDefined();
  });
});
