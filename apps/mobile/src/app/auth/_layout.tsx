import { Spinner } from "@repo/ui-native/components/spinner";
import { Redirect, Stack, useGlobalSearchParams, usePathname } from "expo-router";
import { type ReactElement, useState } from "react";
import { View } from "react-native";

import { ScreenFrame } from "../../components/layouts/screen";
import { AUTH_PATHS, returnToOrHome } from "../../features/auth/application/access";
import { useSession } from "../../features/auth/application/auth-queries";
import { LinkParamsSchema } from "../../features/auth/forms/auth-params";

/** The screens an emailed link opens. They do their work for a signed-in person too: verifying a new address. */
const LINK_PATHS: ReadonlySet<string> = new Set([AUTH_PATHS.resetPassword, AUTH_PATHS.verifyEmail, AUTH_PATHS.magicLink]);

/**
 * Whether a signed-in person may stay on `pathname`: the unlock screen, which is for them, and a screen opened from an
 * emailed link, which carries its `token`.
 */
function isForSignedIn(pathname: string, token: string | undefined): boolean {
  return pathname === AUTH_PATHS.unlock || (token !== undefined && LINK_PATHS.has(pathname));
}

/**
 * The auth screens' layout. Someone who opens one while signed in already (a stale address) goes on to their `returnTo`,
 * or home. Once a screen leads (it has seen the person signed out and signs them in, or it opens a link for someone
 * signed in), this leaves the moves to it, since it knows the step: two moves at once would open the destination twice,
 * and a link that asks for a two-factor code must reach the code screen though someone is still signed in. While the
 * stored session is read, a spinner.
 */
export default function AuthLayout(): ReactElement {
  const snapshot = useSession();
  const pathname = usePathname();
  const { returnTo, token } = LinkParamsSchema.parse(useGlobalSearchParams());
  const [isScreenLed, setScreenLed] = useState(false);
  const isLeading = snapshot.status === "signedOut" || (snapshot.status === "signedIn" && isForSignedIn(pathname, token));
  // Derived from the session while rendering, as React allows: it only ever turns on.
  if (isLeading && !isScreenLed) setScreenLed(true);

  if (snapshot.status === "loading") {
    return (
      <ScreenFrame testID="auth-loading">
        <View className="flex-1 items-center justify-center">
          <Spinner size="lg" accessibilityLabel="Loading" />
        </View>
      </ScreenFrame>
    );
  }
  if (snapshot.status === "signedIn" && !isScreenLed) {
    return <Redirect href={returnToOrHome(returnTo)} />;
  }
  return <Stack screenOptions={{ headerShown: false }} />;
}
