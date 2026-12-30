import type { AcceptInviteInput } from "@repo/contracts";

import type { RegistrationGateway } from "../ports/registration-gateway";
import { type AuthStep, stepOrUnavailable } from "./auth-step";
import { AUTH_MESSAGES } from "./messages";
import { stepAfterLink } from "./sign-in";

/** Creates an invited admin's account and signs them in. */
export async function acceptInvite(
  gateway: Pick<RegistrationGateway, "acceptInvite">,
  token: string,
  input: AcceptInviteInput,
): Promise<AuthStep> {
  return stepOrUnavailable(async () => stepAfterLink(await gateway.acceptInvite(token, input), AUTH_MESSAGES.inviteExpired));
}
