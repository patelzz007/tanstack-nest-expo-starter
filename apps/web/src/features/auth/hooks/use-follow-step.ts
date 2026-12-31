// Moving the visitor where the application layer says (application/auth-steps.ts), with TanStack Router itself: a page
// of this app replaces the form that led there and gets the step's message in its history state; another site opens
// with a full page load. There is no navigator port: the router is called here, and tests drive it through the routes.
import type { AuthStep } from "@repo/auth";
import { useIsClient } from "@repo/ui/hooks/use-is-client";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useCallback } from "react";

import { type AuthPlace, placeAfter } from "../application/auth-steps";

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** A message for the page to show on arrival, such as "Your password is changed". Kept out of the address. */
    readonly authNotice?: string;
  }
}

/**
 * A function that takes the visitor to a place. Every navigation runs the root route's `beforeLoad` again, so the next
 * page sees the session a command just wrote. It stays the same between renders.
 */
export function useGoTo(): (place: AuthPlace) => void {
  const navigate = useNavigate();

  return useCallback(
    (place: AuthPlace): void => {
      if (place.kind === "page") {
        const notice = place.note?.notice;
        void navigate({ href: place.href, replace: true, state: notice === undefined ? {} : { authNotice: notice } });
      } else if (place.kind === "site") {
        window.location.assign(place.url);
      }
    },
    [navigate],
  );
}

/**
 * A function that follows each step a form hands on, for the forms' `onNextStep`, as `placeAfter` says: on to
 * `returnTo` once signed in, and to `emailSentPage`, if given, once an email is sent. It stays the same between renders.
 */
export function useFollowStep(returnTo: string | undefined, emailSentPage?: string): (step: AuthStep) => void {
  const goTo = useGoTo();

  return useCallback((step: AuthStep): void => goTo(placeAfter(step, returnTo, emailSentPage)), [goTo, returnTo, emailSentPage]);
}

/**
 * The message the step that led here left for this page, if any. History state never reaches the server, so it is read
 * only once the page runs in the browser: the server's HTML and the first render in the browser then agree.
 */
export function useAuthNotice(): string | undefined {
  const isClient = useIsClient();
  const notice = useRouterState({ select: (state): string | undefined => state.location.state.authNotice });

  return isClient ? notice : undefined;
}
