require("dotenv/config");

module.exports = ({ config }) => {
  const mapsApiKey =
    process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;

  const webClientId =
    process.env.EXPO_PUBLIC_CLERK_GOOGLE_WEB_CLIENT_ID;

  const androidClientId =
    process.env.EXPO_PUBLIC_CLERK_GOOGLE_ANDROID_CLIENT_ID;

  if (!mapsApiKey) {
    throw new Error("Google Maps API key missing.");
  }

  if (!webClientId || !androidClientId) {
    throw new Error("Google OAuth Client IDs missing.");
  }

  if (webClientId === androidClientId) {
    throw new Error(
      "Google Web and Android Client IDs must be different."
    );
  }

  return {
    ...config,

    plugins: [
      ...(config.plugins ?? []),

      // Google Maps

      [
        "react-native-maps",
        {
          androidGoogleMapsApiKey: mapsApiKey,
        },
      ],

      // Android WorkManager crash fix

      [
        "expo-build-properties",
        {
          android: {
            extraProguardRules: `
              -keep class androidx.work.impl.WorkDatabase { *; }
              -keep class androidx.work.impl.WorkDatabase_Impl { *; }
            `,
          },
        },
      ],
    ],

    extra: {
      ...config.extra,

      EXPO_PUBLIC_CLERK_GOOGLE_WEB_CLIENT_ID:
        webClientId,

      EXPO_PUBLIC_CLERK_GOOGLE_ANDROID_CLIENT_ID:
        androidClientId,
    },
  };
};