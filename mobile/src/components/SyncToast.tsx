
import {
  View,
  Text,
  StyleSheet,
  useColorScheme,
} from "react-native";

import Toast, {
  ToastConfig,
} from "react-native-toast-message";

import { Ionicons } from "@expo/vector-icons";

import {
  useSafeAreaInsets,
} from "react-native-safe-area-context";

type ToastType =
  | "success"
  | "error"
  | "info"
  | "warning";

type Props = {
  type: ToastType;
  title?: string;
  description?: string;
};

const themes = {
  success: {
    icon: "checkmark-circle",
    color: "#059669",
    background: "#D1FAE5",
    darkBackground: "#064E3B",
  },

  error: {
    icon: "close-circle",
    color: "#EF4444",
    background: "#FEE2E2",
    darkBackground: "#4C1D25",
  },

  info: {
    icon: "information-circle",
    color: "#3B82F6",
    background: "#DBEAFE",
    darkBackground: "#172E54",
  },

  warning: {
    icon: "warning",
    color: "#D97706",
    background: "#FEF3C7",
    darkBackground: "#493413",
  },
} as const;

function ToastCard({
  type,
  title,
  description,
}: Props) {
  const dark = useColorScheme() === "dark";

  const theme = themes[type];

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        styles.container,
        {
          backgroundColor: dark
            ? "#172536"
            : "#FFFFFF",

          borderColor: dark
            ? "#334155"
            : "#E2E8F0",
        },
      ]}
    >
      {/* ICON */}

      <View
        style={[
          styles.iconContainer,
          {
            backgroundColor: dark
              ? theme.darkBackground
              : theme.background,
          },
        ]}
      >
        <Ionicons
          name={theme.icon}
          size={26}
          color={theme.color}
        />
      </View>

      {/* MESSAGE */}

      <View style={styles.content}>
        <Text
          numberOfLines={2}
          style={[
            styles.title,
            {
              color: dark
                ? "#F8FAFC"
                : "#0F172A",
            },
          ]}
        >
          {title}
        </Text>

        {!!description && (
          <Text
            numberOfLines={3}
            style={[
              styles.description,
              {
                color: dark
                  ? "#CBD5E1"
                  : "#64748B",
              },
            ]}
          >
            {description}
          </Text>
        )}
      </View>
    </View>
  );
}

const toastConfig: ToastConfig = {
  success: ({ text1, text2 }) => (
    <ToastCard
      type="success"
      title={text1}
      description={text2}
    />
  ),

  error: ({ text1, text2 }) => (
    <ToastCard
      type="error"
      title={text1}
      description={text2}
    />
  ),

  info: ({ text1, text2 }) => (
    <ToastCard
      type="info"
      title={text1}
      description={text2}
    />
  ),

  warning: ({ text1, text2 }) => (
    <ToastCard
      type="warning"
      title={text1}
      description={text2}
    />
  ),
};

export default function SyncToast() {
  const insets = useSafeAreaInsets();

  return (
    <Toast
      config={toastConfig}
      position="top"
      topOffset={insets.top + 12}
      visibilityTime={2200}
      autoHide
      swipeable
    />
  );
}

const styles = StyleSheet.create({
  container: {
    width: "92%",
    maxWidth: 480,
    minHeight: 74,

    flexDirection: "row",
    alignItems: "center",

    paddingHorizontal: 15,
    paddingVertical: 13,

    borderRadius: 20,
    borderWidth: 1,

    gap: 13,

    elevation: 7,

    shadowColor: "#000000",
    shadowOffset: {
      width: 0,
      height: 5,
    },
    shadowOpacity: 0.12,
    shadowRadius: 12,
  },

  iconContainer: {
    width: 46,
    height: 46,
    borderRadius: 15,

    alignItems: "center",
    justifyContent: "center",
  },

  content: {
    flex: 1,
    gap: 3,
  },

  title: {
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: -0.2,
  },

  description: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "400",
  },
});