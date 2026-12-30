import { createFileRoute, redirect } from "@tanstack/react-router";

import type { AuthSearch } from "../../features/auth/auth-search";

// /auth on its own has no page of its own: it is where signing in starts.
export const Route = createFileRoute("/auth/")({
  beforeLoad: ({ search }: { readonly search: AuthSearch }): void => {
    throw redirect({ to: "/auth/login", search, replace: true });
  },
});
