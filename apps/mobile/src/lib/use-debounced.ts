import { useEffect, useState } from "react";

/** The value as it was once it had stayed the same for `delayMs`, so that typing does not send a request per letter. */
export function useDebounced<TValue extends string | undefined>(value: TValue, delayMs: number): TValue {
  const [settled, setSettled] = useState(value);

  useEffect((): (() => void) => {
    const timer = setTimeout((): void => setSettled(value), delayMs);
    return (): void => clearTimeout(timer);
  }, [value, delayMs]);

  return settled;
}
