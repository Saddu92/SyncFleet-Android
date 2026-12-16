import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type SetStateAction,
} from "react";

import {
  Text,
  Animated,
  Pressable,
} from "react-native";

import { styles } from "./map.styles";

import type { Notice } from "./map.types";

type Props = {
  currentNotice: Notice | undefined;
  setNotices: Dispatch<SetStateAction<Notice[]>>;
};

export function GeofenceToast({
  currentNotice,
  setNotices,
}: Props) {
  const warningOpacity = useRef(
    new Animated.Value(0)
  ).current;

  // Remove only the currently displayed notice

  const dismissNotice = useCallback(() => {
    setNotices((previous) =>
      previous[0] === currentNotice
        ? previous.slice(1)
        : previous
    );
  }, [setNotices, currentNotice]);

  // Animation and automatic dismissal

  useEffect(() => {
    if (!currentNotice) return;

    warningOpacity.setValue(0);

    const animation = Animated.timing(
      warningOpacity,
      {
        toValue: 1,
        duration: 250,
        useNativeDriver: true,
      }
    );

    animation.start();

    const timer = setTimeout(() => {
      dismissNotice();
    }, 4500);

    return () => {
      animation.stop();

      clearTimeout(timer);
    };
  }, [
    currentNotice,
    warningOpacity,
    dismissNotice,
  ]);

  if (!currentNotice) return null;

  const returned =
    currentNotice.kind === "RETURN";

  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={[
        styles.toast,
        {
          opacity: warningOpacity,

          backgroundColor: returned
            ? "#DCFCE7"
            : "#FEF3C7",

          borderColor: returned
            ? "#16A34A"
            : "#EAB308",
        },
      ]}
    >
      <Text style={styles.toastIcon}>
        {returned ? "✓" : "⚠"}
      </Text>

      <Text
        numberOfLines={3}
        style={[
          styles.toastMessage,
          {
            color: returned
              ? "#14532D"
              : "#713F12",
          },
        ]}
      >
        {currentNotice.message}
      </Text>

      <Pressable
        onPress={dismissNotice}
        hitSlop={12}
        accessibilityLabel="Dismiss notification"
      >
        <Text style={styles.closeText}>×</Text>
      </Pressable>
    </Animated.View>
  );
}