import type { Passkey, Session } from "@repo/contracts";

import { AuthNotConnectedError, type InviteLookup, SignedOutError } from "../outcomes";
import type { AuthGateway } from "../ports/auth-gateway";

// The gateway of every app until #41 wires in the API's client. It holds no data: nobody is ever signed in, and every
// command fails as a server that cannot be reached does, with `AuthNotConnectedError`, so each screen renders, checks
// what was typed, shows that it is working, and then says that sign-in is not connected yet.

/** Fails as a request to a server that is not there. */
async function notConnected<TValue>(): Promise<TValue> {
  throw new AuthNotConnectedError();
}

/** Creates the unconnected gateway. It keeps nothing, so one can be shared by every request, tab and launch. */
export function createUnconnectedAuthGateway(): AuthGateway {
  return {
    mode: "unconnected",

    /** Nobody is signed in. */
    getSession: async (): Promise<Session | null> => null,
    /** An invitation is looked up on the server, which is not there. */
    getInvite: notConnected<InviteLookup>,
    /** Only a signed-in account has passkeys, and nobody is signed in. */
    listPasskeys: async (): Promise<Passkey[]> => {
      throw new SignedOutError();
    },

    signIn: notConnected,
    verifyTwoFactor: notConnected,
    redeemBackupCode: notConnected,
    requestMagicLink: notConnected,
    signInWithMagicLink: notConnected,
    signInWithPasskey: notConnected,
    signInWithProvider: notConnected,
    register: notConnected,
    verifyEmail: notConnected,
    resendVerification: notConnected,
    acceptInvite: notConnected,
    requestPasswordReset: notConnected,
    resetPassword: notConnected,
    updateProfile: notConnected,
    changePassword: notConnected,
    startTwoFactorSetup: notConnected,
    confirmTwoFactorSetup: notConnected,
    disableTwoFactor: notConnected,
    regenerateBackupCodes: notConnected,
    addPasskey: notConnected,
    removePasskey: notConnected,
    /** Signing out while signed out is still signed out. */
    signOut: async (): Promise<void> => undefined,
    signOutEverywhere: notConnected,
    deleteAccount: notConnected,
  };
}
