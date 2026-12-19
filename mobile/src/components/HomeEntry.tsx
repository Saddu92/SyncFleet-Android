import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Animated,
  StyleSheet,
  View,
} from "react-native";

import LottieView from "lottie-react-native";

// ==========================================
// HOME ENTRY ANIMATION
// ==========================================

export default function HomeEntry() {
  const [visible, setVisible] =
    useState(true);

  const opacity =
    useRef(new Animated.Value(1)).current;

  useEffect(() => {
    // Start fading after 800ms

    const timer = setTimeout(() => {
      Animated.timing(opacity, {
        toValue: 0,

        duration: 200,

        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) {
          setVisible(false);
        }
      });
    }, 800);

    return () => {
      clearTimeout(timer);
      opacity.stopAnimation();
    };
  }, [opacity]);

  if (!visible) {
    return null;
  }

  return (
    <Animated.View
      style={[
        styles.overlay,
        { opacity },
      ]}
      onStartShouldSetResponder={() => true}
    >
      <View style={styles.content}>
        <LottieView
          source={require(
            "../../assets/animations/homeEntry.json"
          )}
          autoPlay
          loop={false}
          speed={1}
          resizeMode="contain"
          onAnimationFailure={() => {
            setVisible(false);
          }}
          style={styles.animation}
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: "absolute",

    top: 0,
    bottom: 0,
    left: 0,
    right: 0,

    backgroundColor: "#F8FAFC",

    justifyContent: "center",
    alignItems: "center",

    zIndex: 999,
    elevation: 20,
  },

  content: {
    justifyContent: "center",
    alignItems: "center",
  },

  animation: {
    width: 300,
    height: 180,
  },
});