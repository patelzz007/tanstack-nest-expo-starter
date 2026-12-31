import { Avatar, AvatarBadge, AvatarFallback, AvatarGroup, AvatarGroupCount, AvatarImage } from "@repo/ui/components/avatar";
import { render, screen } from "@testing-library/react";

// jsdom never fetches images, so stand in for one the browser already has cached.
class CachedImage {
  public complete = true;
  public naturalWidth = 32;
}

const Person = () => (
  <Avatar>
    <AvatarImage src="/ada.png" alt="Ada Lovelace" />
    <AvatarFallback>AL</AvatarFallback>
  </Avatar>
);

describe("Avatar", () => {
  it("shows the fallback while the image has not loaded", () => {
    render(<Person />);

    expect(screen.getByText("AL")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("swaps the fallback for the image once loaded", async () => {
    vi.stubGlobal("Image", CachedImage);

    render(<Person />);

    expect(await screen.findByRole("img", { name: "Ada Lovelace" })).toHaveAttribute("src", "/ada.png");
    expect(screen.queryByText("AL")).not.toBeInTheDocument();
  });

  it("records the size and shows a group overflow count", () => {
    render(
      <AvatarGroup>
        <Avatar size="lg" data-testid="avatar">
          <AvatarFallback>AL</AvatarFallback>
        </Avatar>
        <AvatarGroupCount>+3</AvatarGroupCount>
      </AvatarGroup>,
    );

    expect(screen.getByTestId("avatar")).toHaveAttribute("data-size", "lg");
    expect(screen.getByText("+3")).toBeInTheDocument();
  });

  it("pins a badge to its corner", () => {
    render(
      <Avatar>
        <AvatarFallback>AL</AvatarFallback>
        <AvatarBadge data-testid="badge" />
      </Avatar>,
    );

    expect(screen.getByTestId("badge")).toHaveAttribute("data-slot", "avatar-badge");
  });
});
