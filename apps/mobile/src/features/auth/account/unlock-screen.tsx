// The unlock screen, at /auth/unlock: the account guard sends a signed-in person here when they turned biometric
// unlock on, at each launch of the app and each time it goes to the background. It prompts as it opens, or, when it
// opened while the app was in the background, as soon as the app is back. After a cancel or a mismatch it offers to
// try again, and it always offers the password instead, which ends the session so that the person signs in again. The
// rest of the app stays open, so it also offers the way back to it.
import { Alert, type AlertTone } from "@repo/ui-native/components/alert";
import { Button } from "@repo/ui-native/components/button";
import { Spinner } from "@repo/ui-native/components/spinner";
import { MutedText } from "@repo/ui-native/components/text";
import { Redirect, useRouter } from "expo-router";
import FingerprintIcon from "lucide-react-native/icons/fingerprint-pattern";
import { type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { z } from "zod";

import { ScreenFrame } from "../../../components/layouts/screen";
import { useRouteParams } from "../../../lib/route-params";
import { HOME_PATH, returnToOrHome, signInFor } from "../application/access";
import { type BiometricKind, useBiometricAvailability, useSession, useUnlock } from "../application/auth-queries";
import { isUnlockRequired } from "../application/biometric-unlock";
import { UNLOCK_MESSAGES, type UnlockOutcome, useUnlockCommands } from "../application/unlock-commands";
import { AuthFrame } from "../forms/auth-frame";

/** The page to go back to once unlocked. A value that is not a string is dropped, and the home is used. */
const UnlockParamsSchema = z.object({ returnTo: z.string().optional().catch(undefined) });

/** What the person is asked for, by sensor. */
const ASK: Readonly<Record<BiometricKind, string>> = {
  fingerprint: "Touch the fingerprint sensor to open your account.",
  face: "Look at your phone to open your account.",
  iris: "Look at your phone to open your account.",
};

/** How strongly each outcome is shown: a closed prompt is no fault, a lockout cannot be retried now. */
const TONES: Readonly<Record<Exclude<UnlockOutcome, "success">, AlertTone>> = {
  cancelled: "info",
  failed: "warning",
  lockedOut: "error",
  unavailable: "error",
  notAvailable: "error",
};

/** The outcomes after which prompting again cannot work. */
const FINAL: ReadonlySet<UnlockOutcome> = new Set(["unavailable", "notAvailable"]);

/** Where the prompt is. */
type Stage = { readonly kind: "prompting" } | { readonly kind: "ended"; readonly outcome: Exclude<UnlockOutcome, "success"> };

/** The screen while the person is locked out of their account. */
function LockedScreen(): ReactElement {
  const router = useRouter();
  const { isInForeground } = useUnlock();
  const hasPrompted = useRef(false);
  const availability = useBiometricAvailability();
  const { unlock, switchToPassword } = useUnlockCommands();
  const [stage, setStage] = useState<Stage>({ kind: "prompting" });
  const [isLeaving, setLeaving] = useState(false);

  /** Prompts, and shows how it ended. A success unlocks the account, and the screen then leaves by itself. */
  const prompt = useCallback(
    async (): Promise<void> =>
      unlock().then((outcome: UnlockOutcome): void => {
        if (outcome !== "success") setStage({ kind: "ended", outcome });
      }),
    [unlock],
  );

  useEffect((): void => {
    // Once, as the screen opens: a prompt that came back by itself after a cancel would trap the person, so later prompts
    // wait for "Try again". A phone cannot show the prompt over an app in the background, which is where the account
    // guard sends the person when the app leaves the screen, so the first prompt waits for the app to come back.
    if (!isInForeground || hasPrompted.current) return;
    hasPrompted.current = true;
    void prompt();
  }, [isInForeground, prompt]);

  const tryAgain = useCallback(async (): Promise<void> => {
    setStage({ kind: "prompting" });
    await prompt();
  }, [prompt]);

  const signInWithPassword = useCallback(async (): Promise<void> => {
    setLeaving(true);
    // The session ends, and the screen then leaves for the sign-in screen by itself, set to come back.
    await switchToPassword();
  }, [switchToPassword]);

  const description =
    availability?.kind === "available" ? ASK[availability.biometric] : "Use your fingerprint or face to open your account.";

  return (
    <AuthFrame
      tagline="Your account is locked on this phone."
      title="Unlock your account"
      description={description}
      badge={{ icon: FingerprintIcon, tone: "success" }}
      testID="unlock"
    >
      {stage.kind === "prompting" ? (
        <View className="flex-row items-center justify-center gap-2" accessibilityLiveRegion="polite">
          <Spinner />
          <MutedText>Waiting for your fingerprint or face…</MutedText>
        </View>
      ) : (
        <Alert tone={TONES[stage.outcome]} message={UNLOCK_MESSAGES[stage.outcome]} testID="unlock-outcome" />
      )}
      <View className="gap-3">
        {stage.kind === "ended" && !FINAL.has(stage.outcome) ? (
          <Button label="Try again" onPress={(): void => void tryAgain()} />
        ) : null}
        <Button
          label="Use your password instead"
          variant={stage.kind === "ended" && FINAL.has(stage.outcome) ? "primary" : "outline"}
          loading={isLeaving}
          onPress={(): void => void signInWithPassword()}
        />
        <Button label="Back to the app" variant="ghost" onPress={(): void => router.replace(HOME_PATH)} />
      </View>
    </AuthFrame>
  );
}

/**
 * The unlock screen. Without a session it sends the person to sign in; once unlocked, or with unlock off, it goes on to
 * `returnTo`; while either is still being read, a spinner.
 */
export function UnlockScreen(): ReactElement {
  const returnTo = returnToOrHome(useRouteParams(UnlockParamsSchema)?.returnTo);
  const session = useSession();
  const unlock = useUnlock();

  if (session.status === "loading" || unlock.setting === "loading") {
    return (
      <ScreenFrame testID="unlock-loading">
        <View className="flex-1 items-center justify-center">
          <Spinner size="lg" accessibilityLabel="Loading" />
        </View>
      </ScreenFrame>
    );
  }
  if (session.status === "signedOut") return <Redirect href={signInFor(returnTo)} />;
  if (!isUnlockRequired(unlock)) return <Redirect href={returnTo} />;
  return <LockedScreen />;
}
