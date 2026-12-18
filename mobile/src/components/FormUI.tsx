import { useState, type ReactNode } from "react";

import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  type TextInputProps,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import { SafeAreaView } from
  "react-native-safe-area-context";

export const colors = {
  primary: "#047857",
  primaryDark: "#065F46",
  lightGreen: "#ECFDF5",
  background: "#F8FAFC",
  white: "#FFFFFF",
  heading: "#0F172A",
  text: "#334155",
  muted: "#64748B",
  border: "#DCE3EA",
  placeholder: "#94A3B8",
};

// SCREEN CONTAINER

export function FormScreen({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={
          Platform.OS === "ios"
            ? "padding"
            : undefined
        }
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.content}>
            {children}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// SYNCFLEET BRANDING

export function BrandLogo() {
  return (
    <View style={styles.brand}>
      <View style={styles.logoBox}>
        <Ionicons
          name="navigate"
          size={38}
          color="#FFFFFF"
        />
      </View>

      <Text style={styles.logo}>
        Sync
        <Text style={{ color: colors.primary }}>
          Fleet
        </Text>
      </Text>

      <Text style={styles.tagline}>
        Keep your group together.
      </Text>
    </View>
  );
}

// INPUT FIELD

type FieldProps = TextInputProps & {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  password?: boolean;
};

export function FormField({
  label,
  icon,
  password = false,
  style,
  ...props
}: FieldProps) {
  const [focused, setFocused] =
    useState(false);

  const [showPassword, setShowPassword] =
    useState(false);

  return (
    <View style={styles.field}>
      <Text style={styles.label}>
        {label}
      </Text>

      <View
        style={[
          styles.inputContainer,
          focused && styles.focused,
        ]}
      >
        <Ionicons
          name={icon}
          size={21}
          color={
            focused
              ? colors.primary
              : colors.muted
          }
        />

        <TextInput
          {...props}
          accessibilityLabel={label}
          style={[styles.input, style]}
          placeholderTextColor={colors.placeholder}
          selectionColor={colors.primary}
          secureTextEntry={
            password && !showPassword
          }
          onFocus={(event) => {
            setFocused(true);
            props.onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            props.onBlur?.(event);
          }}
        />

        {password && (
          <Pressable
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={
              showPassword
                ? "Hide password"
                : "Show password"
            }
            onPress={() =>
              setShowPassword((old) => !old)
            }
          >
            <Ionicons
              name={
                showPassword
                  ? "eye-off-outline"
                  : "eye-outline"
              }
              size={22}
              color={colors.muted}
            />
          </Pressable>
        )}
      </View>
    </View>
  );
}

// PRIMARY BUTTON

export function PrimaryButton({
  title,
  loading,
  onPress,
}: {
  title: string;
  loading: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        pressed && {
          backgroundColor: colors.primaryDark,
        },
        loading && { opacity: 0.7 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color="#FFFFFF" />
      ) : (
        <>
          <Text style={styles.buttonText}>
            {title}
          </Text>

          <Ionicons
            name="arrow-forward"
            size={20}
            color="#FFFFFF"
          />
        </>
      )}
    </Pressable>
  );
}

// BACK BUTTON

export function BackButton({
  onPress,
  disabled = false,
}: {
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Go back"
      disabled={disabled}
      onPress={onPress}
      style={styles.backButton}
    >
      <Ionicons
        name="arrow-back"
        size={23}
        color={colors.heading}
      />
    </Pressable>
  );
}

export const formStyles = StyleSheet.create({
  title: {
    fontSize: 29,
    fontWeight: "800",
    color: colors.heading,
    letterSpacing: -0.7,
  },

  subtitle: {
    fontSize: 15,
    color: colors.muted,
    lineHeight: 22,
    marginTop: 7,
    marginBottom: 26,
  },

  footer: {
    textAlign: "center",
    color: colors.muted,
    fontSize: 14,
    marginTop: 25,
  },

  link: {
    color: colors.primary,
    fontWeight: "700",
  },

  iconBox: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: "#D1FAE5",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
});

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },

  scroll: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingVertical: 20,
  },

  content: {
    flexGrow: 1,
    width: "100%",
    maxWidth: 460,
    alignSelf: "center",
  },

  brand: {
    alignItems: "center",
    marginBottom: 36,
  },

  logoBox: {
    height: 74,
    width: 74,
    borderRadius: 23,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    elevation: 4,
    marginBottom: 14,
  },

  logo: {
    fontSize: 36,
    fontWeight: "900",
    letterSpacing: -1.2,
    color: colors.heading,
  },

  tagline: {
    fontSize: 15,
    color: colors.muted,
    marginTop: 5,
  },

  field: {
    marginBottom: 18,
  },

  label: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.text,
    marginBottom: 8,
  },

  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.white,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: colors.border,
    paddingHorizontal: 15,
    minHeight: 56,
    gap: 12,
  },

  focused: {
    borderColor: colors.primary,
    backgroundColor: "#F5FFFA",
  },

  input: {
    flex: 1,
    minHeight: 54,
    fontSize: 16,
    color: colors.heading,
    paddingVertical: 10,
  },

  button: {
    minHeight: 56,
    borderRadius: 16,
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginTop: 6,
  },

  buttonText: {
    color: colors.white,
    fontSize: 17,
    fontWeight: "700",
  },

  backButton: {
    width: 46,
    height: 46,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 32,
  },
});