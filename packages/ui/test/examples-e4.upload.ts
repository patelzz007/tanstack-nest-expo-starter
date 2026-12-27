import { act, fireEvent } from "@testing-library/react";

export function fileOf(name: string, type: string, size = 4): File {
  return new File([new Uint8Array(size)], name, { type });
}

/** The hidden file input the example renders. */
export function picker(): HTMLInputElement {
  const input = document.querySelector('input[type="file"]');
  if (!(input instanceof HTMLInputElement)) throw new Error("No file input");
  return input;
}

export function pickFiles(...files: File[]): void {
  fireEvent.change(picker(), { target: { files } });
}

export function dropFiles(zone: Element, ...files: File[]): void {
  fireEvent.dragEnter(zone);
  fireEvent.dragOver(zone);
  fireEvent.drop(zone, { dataTransfer: { files } });
}

/** Runs the examples' simulated uploads forward. */
export async function advance(milliseconds: number): Promise<void> {
  await act(() => vi.advanceTimersByTimeAsync(milliseconds));
}

/**
 * Fakes timers, so that uploads only move when told to, and object URLs, which
 * jsdom does not have.
 */
export function useFakeUploads(): void {
  let made = 0;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: () => `blob:${(made += 1)}`,
    });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
}
