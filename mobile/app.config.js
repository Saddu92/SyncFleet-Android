require("dotenv/config");

module.exports = ({ config }) => {
  const mapsApiKey =
    process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;

  if (!mapsApiKey) {
    throw new Error(
      "Google Maps API key missing."
    );
  }

  const plugins = (config.plugins ?? []).filter(
    (plugin) => {
      const name = Array.isArray(plugin)
        ? plugin[0]
        : plugin;

      return ![
        "@clerk/expo",
        "@clerk/expo-native-components",
        "react-native-maps",
        "expo-build-properties",
        "@react-native-firebase/app",
        "@react-native-firebase/auth",
        "@react-native-google-signin/google-signin",
      ].includes(name);
    }
  );

  return {
    ...config,

    android: {
      ...config.android,

    googleServicesFile:
  process.env.GOOGLE_SERVICES_JSON ??
  "./google-services.json",
    },

    plugins: [
      ...plugins,

      "@react-native-firebase/app",

      "@react-native-firebase/auth",

      "@react-native-google-signin/google-signin",

      [
        "react-native-maps",
        {
          androidGoogleMapsApiKey: mapsApiKey,
        },
      ],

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
  };
};