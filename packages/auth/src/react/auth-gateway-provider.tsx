import { createContext, type ReactNode, useContext } from "react";

import type { AuthGateway } from "../ports/auth-gateway";

/** Thrown by `useAuthGateway` outside an `AuthGatewayProvider`: the app's root forgot to provide one. */
export class MissingAuthGatewayError extends Error {
  public override readonly name = "MissingAuthGatewayError";

  /** Names the fix, since this is always a wiring mistake. */
  public constructor() {
    super("useAuthGateway needs an AuthGatewayProvider above it");
  }
}

const AuthGatewayContext = createContext<AuthGateway | null>(null);

export interface AuthGatewayProviderProps {
  /** The gateway the app's composition root built: the unconnected gateway today, the API client from #41. */
  readonly gateway: AuthGateway;
  readonly children: ReactNode;
}

/**
 * Makes one gateway available to every auth screen below it. The app builds the gateway once, at its root, so a screen
 * never chooses an adapter.
 */
export function AuthGatewayProvider({ gateway, children }: AuthGatewayProviderProps): React.JSX.Element {
  return <AuthGatewayContext value={gateway}>{children}</AuthGatewayContext>;
}

/** The gateway of the nearest `AuthGatewayProvider`. Throws `MissingAuthGatewayError` without one. */
export function useAuthGateway(): AuthGateway {
  const gateway = useContext(AuthGatewayContext);
  if (gateway === null) throw new MissingAuthGatewayError();
  return gateway;
}
