import { createFileRoute, redirect } from "@tanstack/react-router";

import { type AuthSearch, AuthSearchSchema } from "../../features/auth/auth-search";

// /auth on its own has no page: it is where signing in starts.
export const Route = createFileRoute("/auth/")({
  validateSearch: AuthSearchSchema,
  beforeLoad: ({ search }: { readonly search: AuthSearch }): void => {
    throw redirect({ to: "/auth/login", search, replace: true });
  },
});
