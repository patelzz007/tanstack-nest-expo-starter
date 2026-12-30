// The session the account guard let through, handed to the account screens below it. They render only while it holds,
// so none of them has to handle being signed out.
import type { Session } from "@repo/contracts";
import { createContext, type ReactElement, type ReactNode, useContext } from "react";

/** Thrown by `useSignedInSession` outside the account guard: a screen was placed outside src/app/account. */
export class MissingSignedInSessionError extends Error {
  public override readonly name = "MissingSignedInSessionError";

  /** Names the fix, since this is always a wiring mistake. */
  public constructor() {
    super("Account screens need the account guard (src/app/account/_layout.tsx) above them");
  }
}

const SignedInSessionContext = createContext<Session | null>(null);

export interface SignedInSessionProps {
  readonly session: Session;
  readonly children: ReactNode;
}

/** Makes the guard's session available to the screens below it. */
export function SignedInSession({ session, children }: SignedInSessionProps): ReactElement {
  return <SignedInSessionContext value={session}>{children}</SignedInSessionContext>;
}

/** The session of the signed-in person. Throws `MissingSignedInSessionError` outside the account guard. */
export function useSignedInSession(): Session {
  const session = useContext(SignedInSessionContext);
  if (session === null) throw new MissingSignedInSessionError();
  return session;
}
