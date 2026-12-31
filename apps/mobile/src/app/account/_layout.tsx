import { Spinner } from "@repo/ui-native/components/spinner";
import { Redirect, Stack, usePathname } from "expo-router";
import { type ReactElement, useState } from "react";
import { View } from "react-native";

import { ScreenFrame } from "../../components/layouts/screen";
import { SignedInSession } from "../../features/auth/account/signed-in-session";
import { type ReturnToTarget, signInFor, unlockFor } from "../../features/auth/application/access";
import { useSession, useUnlock } from "../../features/auth/application/auth-queries";
import { isUnlockRequired } from "../../features/auth/application/biometric-unlock";

/** The profile is always the stack's first screen, even when a link opens another: going back lands on it. */
const ACCOUNT_STACK_SETTINGS = { anchor: "index" };

// Expo Router reads the stack's settings from this exact export name.
export { ACCOUNT_STACK_SETTINGS as unstable_settings };

/**
 * Sends the person to `target`, set to come back. The target is kept from the moment the redirect first rendered: once
 * the screens below have gone, the router reports the stack's first screen instead, and the redirect must not follow.
 */
function KeptRedirect({ target }: { readonly target: ReturnToTarget }): ReactElement {
  const [href] = useState(target);
  return <Redirect href={href} />;
}

/**
 * The account screens' guard. While the stored session and the unlock setting are read it shows a spinner; without a
 * session it sends the person to sign in, set to come back here (`/auth/login?returnTo=/account/password`); when
 * biometric unlock is on and the account is locked, at launch and each time the app goes to the background, to the
 * unlock screen the same way; otherwise it shows the screens and hands them the session. A session that ends while a screen is open, by a sign-out or on the server, sends the
 * person to sign in the same way. `Stack.Protected` could not carry the address to come back to (D7).
 */
export default function AccountLayout(): ReactElement {
  const snapshot = useSession();
  const unlock = useUnlock();
  const pathname = usePathname();

  if (snapshot.status === "loading" || (snapshot.status === "signedIn" && unlock.setting === "loading")) {
    return (
      <ScreenFrame testID="account-loading">
        <View className="flex-1 items-center justify-center">
          <Spinner size="lg" accessibilityLabel="Loading your account" />
        </View>
      </ScreenFrame>
    );
  }
  if (snapshot.status === "signedOut") return <KeptRedirect key="sign-in" target={signInFor(pathname)} />;
  if (isUnlockRequired(unlock)) return <KeptRedirect key="unlock" target={unlockFor(pathname)} />;
  return (
    <SignedInSession session={snapshot.session}>
      <Stack screenOptions={{ headerShown: false }} />
    </SignedInSession>
  );
}
