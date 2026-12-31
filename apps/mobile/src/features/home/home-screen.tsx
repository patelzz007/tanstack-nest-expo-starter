import { Button } from "@repo/ui-native/components/button";
import { Heading, MutedText } from "@repo/ui-native/components/text";
import { useRouter } from "expo-router";
import { type ReactElement, useCallback, useState } from "react";
import { View } from "react-native";

import { Screen } from "../../components/layouts/screen";
import { ACCOUNT_PATHS, AUTH_PATHS } from "../auth/application/access";
import { useSession } from "../auth/application/auth-queries";
import { HealthCard } from "./components/health-card";
import { LocalDataCard } from "./components/local-data-card";

/**
 * The way to the account: "Account" when signed in, "Sign in" otherwise, and nothing while the stored session is still
 * being read, so the button never changes under a finger.
 */
function AccountEntry(): ReactElement | null {
  const router = useRouter();
  const { status } = useSession();
  if (status === "loading") return null;
  return status === "signedIn" ? (
    <Button label="Account" variant="outline" onPress={() => router.push(ACCOUNT_PATHS.profile)} />
  ) : (
    <Button label="Sign in" variant="outline" onPress={() => router.push(AUTH_PATHS.login)} />
  );
}

/** The start screen: the ways into the app, the account, whether the API is up, and the data kept on the phone. */
export function HomeScreen(): ReactElement {
  const router = useRouter();
  const [timesCleared, setTimesCleared] = useState(0);
  const countCleared = useCallback((): void => setTimesCleared((times): number => times + 1), []);

  return (
    <Screen testID="home">
      <View className="gap-1">
        <Heading>Mobile</Heading>
        <MutedText>Expo + Uniwind is ready.</MutedText>
      </View>
      <View className="gap-3">
        <Button label="Todos" onPress={() => router.push("/todos")} />
        <Button label="Component gallery" variant="outline" onPress={() => router.push("/showcase")} />
        <AccountEntry />
      </View>
      {/* A cleared cache no longer has the result this card is showing, so the card starts again. */}
      <HealthCard key={timesCleared} />
      <LocalDataCard onCleared={countCleared} />
    </Screen>
  );
}
