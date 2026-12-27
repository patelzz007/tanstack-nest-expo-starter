import { Button } from "@repo/ui-native/components/button";
import { useRouter } from "expo-router";
import type { ReactElement } from "react";
import { Text, View } from "react-native";

/** The start screen, with the way into the component gallery. */
export default function HomeScreen(): ReactElement {
  const router = useRouter();
  return (
    <View className="flex-1 items-center justify-center gap-2 bg-background p-6">
      <Text className="font-sans-semibold text-2xl text-foreground">Mobile</Text>
      <Text className="font-sans text-muted-foreground">Expo + Uniwind is ready.</Text>
      <Button label="Component gallery" onPress={() => router.push("/showcase")} />
    </View>
  );
}
