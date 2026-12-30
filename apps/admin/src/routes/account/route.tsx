import { createFileRoute, Outlet } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { AccountShell } from "../../features/auth/account-shell";
import { requireAdmin } from "../../features/auth/guards";

// The account pages, for an admin. Their guard gives them the session as `account`, read again whenever a form changes
// it.
export const Route = createFileRoute("/account")({
  beforeLoad: requireAdmin,
  component: AccountPages,
});

/** The frame around the account page of the address. */
function AccountPages(): ReactElement {
  const account = Route.useRouteContext({ select: (context) => context.account });

  return (
    <AccountShell account={account}>
      <Outlet />
    </AccountShell>
  );
}
