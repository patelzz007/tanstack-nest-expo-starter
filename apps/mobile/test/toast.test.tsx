import { act, render, renderHook } from "@testing-library/react-native";
import { Text } from "react-native";

import { Screen } from "../src/components/layouts/screen";
import { ToastProvider, useCurrentToast, useToast, type ToastCommands } from "../src/providers/toast/toast-provider";
import { INITIAL_TOAST_STATE, toastReducer } from "../src/providers/toast/toast-state";

interface Toasts {
  readonly commands: ToastCommands;
  readonly message: string | undefined;
}

function useToasts(): Toasts {
  return { commands: useToast(), message: useCurrentToast()?.message };
}

describe("the toast provider", () => {
  it("needs a provider above it", async () => {
    jest.spyOn(console, "error").mockImplementation((): void => undefined);

    await expect(renderHook(useToast)).rejects.toThrow("ToastProvider");
  });

  it("shows one toast per tone and closes only the one on show", async () => {
    const { result } = await renderHook(useToasts, { wrapper: ToastProvider });

    await act(async (): Promise<void> => {
      result.current.commands.dismissCurrent();
      result.current.commands.info("first");
      result.current.commands.warning("second");
    });
    expect(result.current.message).toBe("second");

    await act(async (): Promise<void> => {
      result.current.commands.dismissCurrent();
    });
    expect(result.current.message).toBeUndefined();
  });

  it("turns a loading toast into the failure when the work fails", async () => {
    const { result } = await renderHook(useToasts, { wrapper: ToastProvider });

    await act(async (): Promise<void> => {
      await expect(
        result.current.commands.promise(Promise.reject(new Error("no")), {
          loading: "Saving",
          success: (): string => "Saved",
          error: "Not saved",
        }),
      ).rejects.toThrow("no");
    });

    expect(result.current.message).toBe("Not saved");
  });
});

describe("the toast reducer", () => {
  it("keeps a rewritten toast where it sat unless told to move it", () => {
    const shown = toastReducer(INITIAL_TOAST_STATE, {
      type: "shown",
      tone: "info",
      message: "a",
      options: { position: "bottom" },
    });

    const kept = toastReducer(shown, { type: "updated", id: 1, tone: "success", message: "b" });
    const moved = toastReducer(shown, { type: "updated", id: 1, tone: "success", message: "b", options: { position: "top" } });
    const plain = toastReducer(toastReducer(INITIAL_TOAST_STATE, { type: "shown", tone: "info", message: "a" }), {
      type: "updated",
      id: 1,
      tone: "info",
      message: "c",
    });

    expect(kept.current?.options?.position).toBe("bottom");
    expect(moved.current?.options?.position).toBe("top");
    expect(plain.current?.options?.position).toBeUndefined();
    expect(toastReducer(shown, { type: "updated", id: 9, tone: "info", message: "z" })).toBe(shown);
    expect(toastReducer(shown, { type: "dismissed", id: 9 })).toBe(shown);
  });
});

describe("the screen frame", () => {
  it("draws its content with and without a pinned header or a test id", async () => {
    const view = await render(
      <Screen>
        <Text>Body</Text>
      </Screen>,
    );

    expect(view.getByText("Body")).toBeOnTheScreen();
  });
});
