import { createFileRoute, Outlet } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { AuthFrame } from "../../features/auth/auth-page";
import { AuthSearchSchema } from "../../features/auth/auth-search";
import { requireSignedOut } from "../../features/auth/route-guards";

// Every page under /auth, in one frame. A visitor who is signed in already goes on to where they were headed.
export const Route = createFileRoute("/auth")({
  validateSearch: AuthSearchSchema,
  beforeLoad: requireSignedOut,
  component: AuthPages,
});

/** The brand panel and the theme button, around the page of the address. */
function AuthPages(): ReactElement {
  return (
    <AuthFrame>
      <Outlet />
    </AuthFrame>
  );
}
