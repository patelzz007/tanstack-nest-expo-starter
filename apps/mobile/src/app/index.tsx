import type { ReactElement } from "react";
import { Text, View } from "react-native";

/** The placeholder start screen. */
export default function HomeScreen(): ReactElement {
  return (
    <View className="flex-1 items-center justify-center gap-2 bg-background p-6">
      <Text className="font-sans-semibold text-2xl text-foreground">Mobile</Text>
      <Text className="font-sans text-muted-foreground">Expo + Uniwind is ready.</Text>
    </View>
  );
}
