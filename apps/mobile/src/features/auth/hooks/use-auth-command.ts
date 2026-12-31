// How an auth form runs one of its actions: one at a time, with what is under way known so its button can show it,
// then either the error shown on the form or the next step handed to the screen. Every form of the sign-in family runs
// its actions through it, so none can send twice or navigate by itself.
import { useCallback, useRef, useState } from "react";

import type { AuthStep } from "../application/auth-commands";
import type { SubmitError } from "./use-form-feedback";

/** Every step but `error`, which the form shows itself: what the screen acts on. */
export type NextStep = Exclude<AuthStep, { readonly kind: "error" }>;

/** Where an `error` step goes: the form's feedback. */
export interface StepFeedback {
  readonly show: (error: SubmitError) => void;
  readonly clear: () => void;
}

/** What is under way, and the way to start something. */
export interface AuthCommand<TPending> {
  /** What is under way, or `null`. A form shows it on the button that started it and turns the others off. */
  readonly pending: TPending | null;
  /**
   * Runs `command` unless something is under way already, which a second press then leaves alone. Clears the previous
   * message first; an `error` step is shown, any other is handed to `onNextStep`.
   */
  readonly run: (next: TPending, command: () => Promise<AuthStep>) => Promise<void>;
}

/** The runner of one form's actions. `TPending` names what can be under way, such as `"passkey"`. */
export function useAuthCommand<TPending>(feedback: StepFeedback, onNextStep: (step: NextStep) => void): AuthCommand<TPending> {
  // The ref answers at once, before React has drawn the button as busy; the state is what the button is drawn from.
  const busy = useRef(false);
  const [pending, setPending] = useState<TPending | null>(null);
  const { show, clear } = feedback;

  const run = useCallback(
    async (next: TPending, command: () => Promise<AuthStep>): Promise<void> => {
      if (busy.current) return;
      busy.current = true;
      // As a function, so that a `TPending` that is itself a function is stored, not called.
      setPending((): TPending => next);
      clear();
      try {
        const step = await command();
        if (step.kind === "error") show(step);
        else onNextStep(step);
      } finally {
        busy.current = false;
        setPending(null);
      }
    },
    [show, clear, onNextStep],
  );

  return { pending, run };
}
