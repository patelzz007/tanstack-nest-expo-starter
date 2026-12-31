// @vitest-environment jsdom
// The file type examples' helpers and the resolver playground: sizes in KB and MB, and an unknown extension explained as a neutral page.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { formatSize } from "@/features/showcase/examples/file-type/file-type-8";
import { FileType9Example } from "@/features/showcase/examples/file-type/file-type-9";

import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

afterEach((): void => {
  cleanup();
});

describe("file type size helper", () => {
  it("prints a size under a megabyte in KB and above it in MB", () => {
    expect(formatSize(640_000)).toBe("640 KB");
    expect(formatSize(2_500_000)).toBe("2.5 MB");
  });
});

describe("FileType9Example", () => {
  installJsdomUiShims();

  it("explains an unknown extension as a neutral page with its label", () => {
    render(<FileType9Example />, { wrapper: UiKitTestProviders });

    fireEvent.change(screen.getByPlaceholderText("invoice.docx or image/png"), { target: { value: "notes.zzq" } });

    expect(screen.getByText("Unknown extension, so it shows a neutral page with its label.")).toBeTruthy();
  });
});
