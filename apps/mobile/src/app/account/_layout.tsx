import { Spinner } from "@repo/ui-native/components/spinner";
import { Redirect, Stack, usePathname } from "expo-router";
import { type ReactElement, useState } from "react";
import { View } from "react-native";

import { ScreenFrame } from "../../components/screen";
import { SignedInSession } from "../../features/auth/account/signed-in-session";
import { signInFor } from "../../features/auth/application/access";
import { useSession } from "../../features/auth/application/auth-queries";

/** The profile is always the stack's first screen, even when a link opens another: going back lands on it. */
const ACCOUNT_STACK_SETTINGS = { anchor: "index" };

// Expo Router reads the stack's settings from this exact export name.
export { ACCOUNT_STACK_SETTINGS as unstable_settings };

/**
 * Sends the person to sign in, set to come back to `from`. The address is kept from the moment the session ended: once
 * the screens below have gone, the router reports the stack's first screen instead, and the redirect must not follow.
 */
function SignInRedirect({ from }: { readonly from: string }): ReactElement {
  const [href] = useState(() => signInFor(from));
  return <Redirect href={href} />;
}

/**
 * The account screens' guard. While the stored session is read it shows a spinner; without a session it sends the
 * person to sign in, set to come back here (`/auth/login?returnTo=/account/password`); with one, it shows the screens
 * and hands them the session. A session that ends while a screen is open, by a sign-out or on the server, sends the
 * person to sign in the same way. `Stack.Protected` could not carry the address to come back to (D7).
 */
export default function AccountLayout(): ReactElement {
  const snapshot = useSession();
  const pathname = usePathname();

  if (snapshot.status === "loading") {
    return (
      <ScreenFrame testID="account-loading">
        <View className="flex-1 items-center justify-center">
          <Spinner size="lg" accessibilityLabel="Loading your account" />
        </View>
      </ScreenFrame>
    );
  }
  if (snapshot.status === "signedOut") return <SignInRedirect from={pathname} />;
  return (
    <SignedInSession session={snapshot.session}>
      <Stack screenOptions={{ headerShown: false }} />
    </SignedInSession>
  );
}
