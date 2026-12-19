import Toast from "react-native-toast-message";

type ToastType =
  | "success"
  | "error"
  | "info"
  | "warning";

// ==========================================
// GLOBAL TOAST HANDLER
// ==========================================

function showToast(
  type: ToastType,
  title: string,
  description?: string,
  duration = 2200
) {
  Toast.show({
    type,
    text1: title,
    text2: description,

    position: "top",

    visibilityTime: duration,

    autoHide: true,

    onPress: () => Toast.hide(),
  });
}

// ==========================================
// SUCCESS
// ==========================================

export function showSuccess(
  title: string,
  description?: string
) {
  showToast(
    "success",
    title,
    description,
    2200
  );
}

// ==========================================
// ERROR
// ==========================================

export function showError(
  title: string,
  description?: string
) {
  showToast(
    "error",
    title,
    description,
    3500
  );
}

// ==========================================
// INFORMATION
// ==========================================

export function showInfo(
  title: string,
  description?: string
) {
  showToast(
    "info",
    title,
    description,
    2500
  );
}

// ==========================================
// WARNING
// ==========================================

export function showWarning(
  title: string,
  description?: string
) {
  showToast(
    "warning",
    title,
    description,
    3000
  );
}

// ==========================================
// COMMON MESSAGES
// ==========================================

export const notify = {
  loginSuccess: () =>
    showSuccess(
      "Signed in successfully",
      "Welcome back to SyncFleet!"
    ),

  registerSuccess: () =>
    showSuccess(
      "Account created",
      "Your journey starts here."
    ),

  logoutSuccess: () =>
    showInfo(
      "Signed out",
      "See you on your next trip!"
    ),

  tripCreated: (code: string) =>
    showSuccess(
      "Trip created!",
      `Trip code: ${code}`
    ),

  tripJoined: (code: string) =>
    showSuccess(
      "Trip joined!",
      `Connected to trip ${code}`
    ),

  codeCopied: () =>
    showInfo(
      "Trip code copied",
      "Share it with your friends."
    ),

  profileUpdated: () =>
    showSuccess(
      "Profile updated",
      "Your changes have been saved."
    ),

  networkError: () =>
    showError(
      "Connection failed",
      "Check your internet and try again."
    ),

  locationRequired: () =>
    showWarning(
      "Location required",
      "Enable location access to continue."
    ),

  invalidCode: () =>
    showWarning(
      "Invalid trip code",
      "Enter a valid 6-character code."
    ),

  missingFields: () =>
    showWarning(
      "Missing information",
      "Please fill in all required fields."
    ),

  sameLocation: () =>
    showWarning(
      "Choose different locations",
      "Starting point and destination cannot be the same."
    ),

  trackingEnabled: () =>
    showSuccess(
      "Background tracking enabled",
      "Your group can follow your location."
    ),

  trackingDisabled: () =>
    showInfo(
      "Background tracking disabled",
      "Keep the app open to share your location."
    ),
};