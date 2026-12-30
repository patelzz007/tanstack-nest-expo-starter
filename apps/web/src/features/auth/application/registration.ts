// Registering: the register form's commands, and where each step leads. The name typed in goes on, out of the address,
// to the page that says the verification email is on its way, whose demo link names the account with it.
import type { AuthStep } from "@repo/auth";
import type { RegisterInput } from "@repo/contracts";
import { useCallback, useMemo, useRef } from "react";

import { type RegisterCommands, useRegisterCommands } from "./auth-commands";
import { type AuthNavigator, type AuthPlace, goTo, placeAfter } from "./auth-steps";

/** Where a step of registering leads: as any step does, with the typed `name` left for the verify-email page. */
export function placeAfterRegister(step: AuthStep, returnTo: string | undefined, name: string | undefined): AuthPlace {
  const place = placeAfter(step, returnTo);
  if (step.kind !== "verifyEmail" || place.kind !== "page" || name === undefined) return place;

  return { ...place, note: { ...place.note, name } };
}

/** The register form's actions and step handler, which remember the name sent. */
export interface Registration {
  readonly actions: RegisterCommands;
  readonly onNextStep: (step: AuthStep) => void;
}

/** Registering through `navigator`, back to `returnTo` in the end. */
export function useRegistration(navigator: AuthNavigator, returnTo: string | undefined): Registration {
  const commands = useRegisterCommands();
  const typedName = useRef<string | undefined>(undefined);
  const actions = useMemo(
    (): RegisterCommands => ({
      ...commands,
      register: (input: RegisterInput): Promise<AuthStep> => {
        typedName.current = input.name;
        return commands.register(input);
      },
    }),
    [commands],
  );
  const onNextStep = useCallback(
    (step: AuthStep): void => goTo(navigator, placeAfterRegister(step, returnTo, typedName.current)),
    [navigator, returnTo],
  );

  return { actions, onNextStep };
}
