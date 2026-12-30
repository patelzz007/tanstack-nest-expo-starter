import { createFileRoute, Outlet } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { AuthFrame } from "../../features/auth/auth-page";
import { AuthSearchSchema } from "../../features/auth/auth-search";

// Every page under /auth, in one frame. Each page guards itself: a signed-in visitor leaves the sign-in pages, but
// not the pages an emailed link opens.
export const Route = createFileRoute("/auth")({
  validateSearch: AuthSearchSchema,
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
