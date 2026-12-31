import { ReturnToSchema } from "@repo/contracts";

/**
 * The page to go back to after signing in: `candidate` when it is a safe path on this site (see `ReturnToSchema`), and
 * `undefined` otherwise. A `returnTo` arrives in a URL that anyone can write, so it is never used unchecked. Callers fall
 * back to their app's home: `safeReturnTo(search.returnTo) ?? "/"`.
 */
export function safeReturnTo(candidate: string | undefined): string | undefined {
  if (candidate === undefined) return undefined;
  const result = ReturnToSchema.safeParse(candidate);
  return result.success ? result.data : undefined;
}
