import { type ComponentType, lazy, type ReactElement, Suspense } from "react";

/** Loaded only while developing. A production build replaces the condition and leaves the import out. */
const Devtools: ComponentType | undefined = import.meta.env.DEV
  ? lazy(async (): Promise<{ default: ComponentType }> => {
      const { ReactQueryDevtools } = await import("@tanstack/react-query-devtools");
      return { default: ReactQueryDevtools };
    })
  : undefined;

/** The button that opens TanStack Query's devtools, while developing. */
export function QueryDevtools(): ReactElement | null {
  if (Devtools === undefined) return null;

  return (
    <Suspense>
      <Devtools />
    </Suspense>
  );
}
