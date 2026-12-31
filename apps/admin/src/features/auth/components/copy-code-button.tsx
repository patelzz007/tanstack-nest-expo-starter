// The copy control of the showcase's code blocks. The showcase is open to everyone, but copying its code is for admins:
// anyone else sees "Sign in to copy" in the same place, which comes back to the same page once signed in. The code
// itself stays readable either way.
import { buttonVariants } from "@repo/ui/components/button";
import { CodeBlockCopyButton } from "@repo/ui/components/code-block/code-block";
import { cn } from "@repo/ui/lib/utils";
import { Link, rootRouteId, useLocation, useRouteContext } from "@tanstack/react-router";
import { LockIcon } from "lucide-react";
import type { ReactElement } from "react";

import { copyCodeAccess, SIGN_IN_PATH } from "../application/access";

export interface CopyCodeButtonProps {
  readonly className?: string;
}

/**
 * The code block's copy button for an admin, and a link to sign in for anyone else. Sits in a code block's header. The
 * link looks like the header's buttons but stays a link, since it opens another page.
 */
export function CopyCodeButton({ className }: CopyCodeButtonProps): ReactElement {
  const { session } = useRouteContext({ from: rootRouteId });
  const here = useLocation({ select: (location): string => location.href });
  const access = copyCodeAccess(session, here);

  if (access.kind === "copy") return <CodeBlockCopyButton className={className} />;

  return (
    <Link
      to={SIGN_IN_PATH}
      search={{ returnTo: access.returnTo }}
      className={cn(buttonVariants({ variant: "ghost", size: "xs" }), className)}
    >
      <LockIcon data-icon="inline-start" aria-hidden="true" />
      Sign in to copy
    </Link>
  );
}
