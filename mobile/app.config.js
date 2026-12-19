// require("dotenv/config");

// module.exports = ({ config }) => {
//   const mapsApiKey =
//     process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;

//   if (!mapsApiKey) {
//     throw new Error(
//       "Google Maps API key missing."
//     );
//   }

//   const plugins = (config.plugins ?? []).filter(
//     (plugin) => {
//       const name = Array.isArray(plugin)
//         ? plugin[0]
//         : plugin;

//       return ![
//         "@clerk/expo",
//         "@clerk/expo-native-components",
//         "react-native-maps",
//         "expo-build-properties",
//         "@react-native-firebase/app",
//         "@react-native-firebase/auth",
//         "@react-native-google-signin/google-signin",
//       ].includes(name);
//     }
//   );

//   return {
//     ...config,

//     android: {
//       ...config.android,

//     googleServicesFile:
//   process.env.GOOGLE_SERVICES_JSON ??
//   "./google-services.json",
//     },

//     plugins: [
//       ...plugins,

//       "@react-native-firebase/app",

//       "@react-native-firebase/auth",

//       "@react-native-google-signin/google-signin",

//       [
//         "react-native-maps",
//         {
//           androidGoogleMapsApiKey: mapsApiKey,
//         },
//       ],

//       [
//         "expo-build-properties",
//         {
//           android: {
//             extraProguardRules: `
//               -keep class androidx.work.impl.WorkDatabase { *; }
//               -keep class androidx.work.impl.WorkDatabase_Impl { *; }
//             `,
//           },
//         },
//       ],
//     ],
//   };
// };

require("dotenv/config");

module.exports = ({ config }) => {
  // ==========================================
  // BUILD VARIANT
  // ==========================================

  const isBeta =
    process.env.EXPO_PUBLIC_APP_VARIANT === "beta";

  // ==========================================
  // GOOGLE MAPS
  // ==========================================

  const mapsApiKey =
    process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;

  if (!mapsApiKey) {
    throw new Error(
      "Google Maps API key missing."
    );
  }

  // ==========================================
  // FIREBASE CONFIGURATION
  // ==========================================

  const googleServicesFile = isBeta
    ? process.env.GOOGLE_SERVICES_BETA_JSON ??
      "./google-services-beta.json"
    : process.env.GOOGLE_SERVICES_JSON ??
      "./google-services.json";

  // ==========================================
  // REMOVE DUPLICATE PLUGINS
  // ==========================================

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

    // ========================================
    // APP IDENTITY
    // ========================================

    name: isBeta
      ? "SyncFleet Beta"
      : "SyncFleet",

    scheme: isBeta
      ? "syncfleetbeta"
      : "syncfleet",

    // ========================================
    // ANDROID
    // ========================================

    android: {
      ...config.android,

      package: isBeta
        ? "com.syncfleet.beta"
        : "com.syncfleet.app",

      googleServicesFile,
    },

    // ========================================
    // PLUGINS
    // ========================================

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

      // Preserve WorkManager crash fix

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