// Leaving the auth screens when they are not inside the app's stack: nothing to tidy, only the move to make.
import { renderHook } from "@testing-library/react-native";

import { useAuthNavigation } from "../../../src/features/auth/hooks/use-auth-navigation";

const mockDismissTo = jest.fn<undefined, [string]>();

jest.mock("expo-router", () => ({
  useRouter: (): { readonly dismissTo: (href: string) => void } => ({
    dismissTo: (href: string): void => {
      mockDismissTo(href);
    },
  }),
  useNavigation: (): { readonly getParent: () => undefined } => ({ getParent: (): undefined => undefined }),
}));

describe("leaving from a screen with no stack above it", () => {
  it("goes to the destination", async () => {
    const { result } = await renderHook(() => useAuthNavigation("/todos"));

    result.current.leave();

    expect(mockDismissTo).toHaveBeenCalledWith("/todos");
  });
});
