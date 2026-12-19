import { useState } from "react";

import {
  View,
  Text,
  ActivityIndicator,
  StyleSheet,
} from "react-native";

import LottieView from "lottie-react-native";

type Props = {
  size?: number;
  message?: string;
  fullScreen?: boolean;
};

export default function GlobalLoader({
  size = 130,
  message,
  fullScreen = false,
}: Props) {
  const [failed, setFailed] = useState(false);

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={message || "Loading"}
      style={[
        styles.container,
        fullScreen && styles.fullScreen,
      ]}
    >
      {failed ? (
        <ActivityIndicator
          size="large"
          color="#047857"
        />
      ) : (
        <LottieView
          source={require(
            "../../assets/animations/loading.json"
          )}
          autoPlay
          loop
          speed={1}
          resizeMode="contain"
          onAnimationFailure={() => {
            setFailed(true);
          }}
          style={{
            width: size,
            height: size,
          }}
        />
      )}

      {!!message && (
        <Text style={styles.message}>
          {message}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
  },

  fullScreen: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },

  message: {
    marginTop: 8,
    color: "#64748B",
    fontSize: 15,
    fontWeight: "500",
    textAlign: "center",
  },
});