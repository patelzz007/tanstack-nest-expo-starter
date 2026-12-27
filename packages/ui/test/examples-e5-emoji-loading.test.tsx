import { Pattern as Reactions } from "@repo/ui/components/examples/c-emoji-picker-3";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// The emoji data is cached per module, so the loading state needs a file that never gets it.
vi.mock("@repo/ui/lib/emoji-picker/bundled-data", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@repo/ui/lib/emoji-picker/bundled-data")>()),
  loadBundledEmojiData: () => new Promise<object>(() => {}),
}));

describe("message reactions before the emoji data arrives", () => {
  it("shows the quick reactions, disabled, under their glyphs", async () => {
    render(<Reactions />);

    await userEvent.click(screen.getByRole("button", { name: "Add reaction" }));

    const quick = await screen.findByRole("group", { name: "Quick reactions" });
    const thumbs = within(quick).getByRole("button", { name: "👍" });
    expect(thumbs).toBeDisabled();
    expect(thumbs).toHaveAttribute("aria-pressed", "false");
  });
});
