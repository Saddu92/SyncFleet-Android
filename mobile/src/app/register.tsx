
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { router } from "expo-router";
import { register } from "../services/auth";
import { saveToken } from "../services/storage";

export default function RegisterScreen() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

//   const handleRegister = async () => {
//     console.log("Button pressed");
//     if (!name.trim() || !email.trim() || !password) {
//       Alert.alert("Missing Information", "Please fill in all fields.");
//       return;
//     }

//     if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
//       Alert.alert("Invalid Email", "Please enter a valid email address.");
//       return;
//     }

//     if (password.length < 6) {
//       Alert.alert(
//         "Weak Password",
//         "Please use a password with at least 6 characters."
//       );
//       return;
//     }

//     try {
//       setLoading(true);

//       const data = await register(name, email, password);

//       console.log("REGISTER RESPONSE:", data);

//       // Some registration APIs return a token immediately.
//       if (data.token) {
//         await saveToken(data.token);
//         Alert.alert("Success", "Your account has been created!", [
//           {
//             text: "Continue",
//             onPress: () => router.replace("/home"),
//           },
//         ]);
//       } else {
//         // If registration does not return a token, log in separately.
//         Alert.alert(
//           "Account Created",
//           "Your account was created. Please log in.",
//           [
//             {
//               text: "Go to Login",
//               onPress: () => router.replace("/"),
//             },
//           ]
//         );
//       }
//     } catch (error: any) {
//       console.log(
//         "REGISTER ERROR:",
//         error.response?.data || error.message
//       );

//       const message =
//         error.response?.data?.message ||
//         "Could not create your account. Please try again.";

//       Alert.alert("Registration Failed", message);
//     } finally {
//       setLoading(false);
//     }
//   };

const handleRegister = async () => {
  console.log("1. REGISTER BUTTON PRESSED");
  console.log("2. FORM VALUES:", {
    name: name.trim(),
    email: email.trim(),
    passwordEntered: password.length > 0,
  });

  if (!name.trim() || !email.trim() || !password) {
    console.log("3. VALIDATION FAILED: Missing fields");
    Alert.alert("Missing Information", "Please fill in all fields.");
    return;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    console.log("3. VALIDATION FAILED: Invalid email");
    Alert.alert("Invalid Email", "Please enter a valid email address.");
    return;
  }

  if (password.length < 6) {
    console.log("3. VALIDATION FAILED: Password too short");
    Alert.alert(
      "Weak Password",
      "Please use a password with at least 6 characters."
    );
    return;
  }

  try {
    console.log("4. CALLING REGISTER API");
    setLoading(true);

    const data = await register(name, email, password);

    console.log("5. REGISTER RESPONSE:", data);

    if (data.token) {
      await saveToken(data.token);
      console.log("6. TOKEN SAVED");

      Alert.alert("Success", "Your account has been created!", [
        {
          text: "Continue",
          onPress: () => router.replace("/home"),
        },
      ]);
    } else {
      Alert.alert(
        "Account Created",
        "Your account was created. Please log in.",
        [{ text: "Go to Login", onPress: () => router.replace("/") }]
      );
    }
  } catch (error: any) {
    console.log(
      "7. REGISTER ERROR:",
      error.response?.data || error.message
    );

    Alert.alert(
      "Registration Failed",
      error.response?.data?.message ||
        error.message ||
        "Could not create your account."
    );
  } finally {
    console.log("8. REGISTRATION FINISHED");
    setLoading(false);
  }
};

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Create Account</Text>
      <Text style={styles.subtitle}>
        Join SyncFleet and start coordinating your trips.
      </Text>

      <Text style={styles.label}>Full Name</Text>
      <TextInput
        style={styles.input}
        placeholder="Enter your name"
        value={name}
        onChangeText={setName}
        autoCapitalize="words"
        editable={!loading}
      />

      <Text style={styles.label}>Email</Text>
      <TextInput
        style={styles.input}
        placeholder="Enter your email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        editable={!loading}
      />

      <Text style={styles.label}>Password</Text>
      <TextInput
        style={styles.input}
        placeholder="Create a password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        editable={!loading}
      />

      <TouchableOpacity
        style={[styles.button, loading && styles.disabledButton]}
        onPress={handleRegister}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.buttonText}>Create Account</Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.loginLink}
        onPress={() => router.replace("/")}
        disabled={loading}
      >
        <Text style={styles.loginText}>
          Already have an account? Log in
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    padding: 24,
    backgroundColor: "#F8FAFC",
  },
  title: {
    fontSize: 30,
    fontWeight: "700",
    color: "#0F172A",
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    color: "#64748B",
    marginTop: 8,
    marginBottom: 28,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: "#334155",
    marginBottom: 7,
    marginTop: 14,
  },
  input: {
    height: 52,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    paddingHorizontal: 14,
    backgroundColor: "#FFFFFF",
    fontSize: 16,
  },
  button: {
    height: 54,
    borderRadius: 12,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 28,
  },
  disabledButton: {
    opacity: 0.7,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  loginLink: {
    alignItems: "center",
    marginTop: 22,
  },
  loginText: {
    color: "#2563EB",
    fontSize: 14,
    fontWeight: "600",
  },
});
