import { Text, View } from 'react-native';

export default function HomeScreen() {
  return (
    <View className="flex-1 items-center justify-center gap-2 bg-background p-6">
      <Text className="text-2xl font-semibold text-foreground">Mobile</Text>
      <Text className="text-muted-foreground">Expo + Uniwind is ready.</Text>
    </View>
  );
}
