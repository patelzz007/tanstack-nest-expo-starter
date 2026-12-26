import { useCopyToClipboard } from "@repo/ui/hooks/use-copy-to-clipboard";
import { act, renderHook } from "@testing-library/react";

const writeText = vi.fn<(value: string) => Promise<void>>();

beforeEach(() => {
  vi.useFakeTimers();
  writeText.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "clipboard");
});

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe("useCopyToClipboard", () => {
  it("writes the value, reports success and resets after the timeout", async () => {
    const onCopy = vi.fn();
    const { result } = renderHook(() => useCopyToClipboard({ onCopy, timeout: 1000 }));

    act(() => result.current.copyToClipboard("secret"));
    await wait(0);

    expect(writeText).toHaveBeenCalledWith("secret");
    expect(onCopy).toHaveBeenCalledTimes(1);
    expect(result.current.isCopied).toBe(true);

    await wait(1000);
    expect(result.current.isCopied).toBe(false);
  });

  it("stays copied when the timeout is zero", async () => {
    const { result } = renderHook(() => useCopyToClipboard({ timeout: 0 }));

    act(() => result.current.copyToClipboard("a"));
    await wait(60_000);

    expect(result.current.isCopied).toBe(true);
  });

  it("ignores an empty value", async () => {
    const { result } = renderHook(() => useCopyToClipboard());

    act(() => result.current.copyToClipboard(""));
    await wait(0);

    expect(writeText).not.toHaveBeenCalled();
    expect(result.current.isCopied).toBe(false);
  });

  it("logs a rejected write and does not claim success", async () => {
    const failure = new Error("denied");
    writeText.mockRejectedValue(failure);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const onCopy = vi.fn();
    const { result } = renderHook(() => useCopyToClipboard({ onCopy }));

    act(() => result.current.copyToClipboard("a"));
    await wait(0);

    expect(log).toHaveBeenCalledWith(failure);
    expect(onCopy).not.toHaveBeenCalled();
    expect(result.current.isCopied).toBe(false);
  });

  it("does nothing where the Clipboard API is missing, such as an insecure origin", () => {
    Reflect.deleteProperty(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
    const { result } = renderHook(() => useCopyToClipboard());

    expect(() => result.current.copyToClipboard("a")).not.toThrow();
  });

  it("keeps the copied state for the full timeout after copying again", async () => {
    const { result } = renderHook(() => useCopyToClipboard({ timeout: 1000 }));

    act(() => result.current.copyToClipboard("a"));
    await wait(800);
    act(() => result.current.copyToClipboard("b"));
    await wait(500);

    expect(result.current.isCopied).toBe(true);
  });
});
