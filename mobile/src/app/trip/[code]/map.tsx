import { View, Text } from "react-native";

export default function MapFallback() {
  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      <Text>Map unavailable on this platform.</Text>
    </View>
  );
}