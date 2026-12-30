import { createFileRoute, Outlet } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { AdminAuthLayout } from "../../features/auth/auth-shell";

// Every page under /auth shares the brand panel and the theme toggle. Who may see each page is the page's own guard.
export const Route = createFileRoute("/auth")({
  component: AuthPages,
});

/** The auth layout around the page of the address. */
function AuthPages(): ReactElement {
  return (
    <AdminAuthLayout>
      <Outlet />
    </AdminAuthLayout>
  );
}
