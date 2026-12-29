import { Accordion, AccordionItem, AccordionTrigger } from "@repo/ui/components/accordion";
import { UiKitLanguageProvider } from "@repo/ui/components/ui-kit-labels-provider";
import { loadUiKitLanguagePack } from "@repo/ui/lib/labels/language-packs";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense } from "react";
import { afterEach, describe, expect, it } from "vite-plus/test";

afterEach((): void => {
  cleanup();
});

describe("reordering an accordion in another language", () => {
  it("names the buttons and announces the place in the provider's language", async () => {
    // The pack loads on demand, and React retries the suspended tree inside `act`.
    await act(async (): Promise<void> => {
      render(
        <Suspense fallback={null}>
          <UiKitLanguageProvider language="ms">
            <Accordion reorderable>
              <AccordionItem value="one">
                <AccordionTrigger>One</AccordionTrigger>
              </AccordionItem>
            </Accordion>
          </UiKitLanguageProvider>
        </Suspense>,
      );
      await loadUiKitLanguagePack("ms");
    });

    await userEvent.click(screen.getByRole("button", { name: "Alih bahagian ke bawah" }));

    expect(screen.getByRole("status").textContent).toBe("Bahagian kini berada di kedudukan 1 daripada 1.");
  });
});
