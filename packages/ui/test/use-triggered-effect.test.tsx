import { useTriggeredEffect, useTriggeredLayoutEffect } from "@repo/ui/hooks/use-triggered-effect";
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

interface Props {
  readonly trigger: string;
  readonly latest: number;
}

describe.each([
  ["useTriggeredEffect", useTriggeredEffect],
  ["useTriggeredLayoutEffect", useTriggeredLayoutEffect],
])("%s", (_name: string, useHook: typeof useTriggeredEffect) => {
  it("runs on mount and per trigger change, with the latest values, cleaning up in between", () => {
    const log = vi.fn<(entry: string) => void>();
    const { rerender, unmount } = renderHook(
      ({ trigger, latest }: Props): void => {
        useHook(trigger, (value: string): (() => void) => {
          log(`run ${value} ${String(latest)}`);
          return (): void => {
            log(`clean ${value}`);
          };
        });
      },
      { initialProps: { trigger: "a", latest: 1 } },
    );
    rerender({ trigger: "a", latest: 2 });
    rerender({ trigger: "b", latest: 3 });
    unmount();
    expect(log.mock.calls.flat()).toStrictEqual(["run a 1", "clean a", "run b 3", "clean b"]);
  });
});
