import {
  Pressable,
  View,
  Text,
  StyleSheet,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import { useSafeAreaInsets } from
  "react-native-safe-area-context";

type Props = {
  unread: number;
  onPress: () => void;
};

export function CommunicationButton({
  unread,
  onPress,
}: Props) {
  const insets = useSafeAreaInsets();

  return (
    <Pressable
      accessibilityLabel="Open trip communication"
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          bottom: insets.bottom + 140,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <Ionicons
        name="chatbubble-ellipses-outline"
        size={25}
        color="#FFFFFF"
      />

      {unread > 0 && (
        <View style={styles.badge}>
          <Text style={styles.count}>
            {unread > 99 ? "99+" : unread}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
  position: "absolute",
  right: 16,
  width: 54,
  height: 54,
  borderRadius: 27,
  backgroundColor: "#00684E",
  borderWidth: 2,
  borderColor: "#FFFFFF",
  alignItems: "center",
  justifyContent: "center",
  elevation: 16,
  zIndex: 100,
  shadowColor: "#000000",
  shadowOpacity: 0.25,
  shadowRadius: 6,
  shadowOffset: {
    width: 0,
    height: 4,
  },
},

  badge: {
    position: "absolute",
    right: -4,
    top: -5,
    backgroundColor: "#EF4444",
    minWidth: 21,
    height: 21,
    paddingHorizontal: 4,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },

  count: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 10,
  },
});