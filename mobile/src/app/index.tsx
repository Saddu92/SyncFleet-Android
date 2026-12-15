import { router } from "expo-router";
import {
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useState } from "react";
import { login } from "../services/auth";
import { getToken, saveToken, saveUser } from "../services/storage";

export default function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

 
const handleLogin = async () => {
  if (!email.trim() || !password) {
    Alert.alert("Error", "Please enter email and password");
    return;
  }

  try {
    setLoading(true);

    const data = await login(email.trim(), password);

    if (!data?.token || !data?.user) {
      throw new Error("Login response is missing token or user data");
    }

    await saveToken(data.token);

    await saveUser({
      id: data.user.id,
      name: data.user.name,
      email: data.user.email,
    });

    const savedToken = await getToken();

    console.log("[LOGIN] Token saved:", Boolean(savedToken));
    console.log("[LOGIN] Token matches response:", savedToken === data.token);

    if (!savedToken) {
      throw new Error("Token was not saved successfully");
    }

    Alert.alert("Success", "Login successful");
    router.replace("/home");
  } catch (error: any) {
    console.error(
      "[LOGIN ERROR]",
      error.response?.data?.message || error.message
    );

    Alert.alert(
      "Login Failed",
      error.response?.data?.message || error.message || "Something went wrong"
    );
  } finally {
    setLoading(false);
  }
};

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.logo}>SyncFleet</Text>

        <Text style={styles.tagline}>
          Keep your group together.
        </Text>
      </View>

      <View style={styles.form}>
        <Text style={styles.heading}>Welcome back</Text>

        <Text style={styles.description}>
          Sign in to continue your journey.
        </Text>

      <TextInput
  style={styles.input}
  placeholder="Email"
  keyboardType="email-address"
  autoCapitalize="none"
  value={email}
  onChangeText={setEmail}
/>

       <TextInput
  style={styles.input}
  placeholder="Password"
  secureTextEntry
  value={password}
  onChangeText={setPassword}
/>

       <TouchableOpacity
  style={styles.button}
  onPress={handleLogin}
  disabled={loading}
>
  <Text style={styles.buttonText}>
    {loading ? "Logging in..." : "Login"}
  </Text>
</TouchableOpacity>

        
<TouchableOpacity
  style={{ alignItems: "center", marginTop: 20 }}
  onPress={() => router.push("/register")}
>
  <Text style={{ color: "#2563EB", fontWeight: "600" }}>
    Don't have an account? Register
  </Text>
</TouchableOpacity>

      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
    justifyContent: "center",
    backgroundColor: "#F8FAFC",
  },

  header: {
    alignItems: "center",
    marginBottom: 50,
  },

  logo: {
    fontSize: 38,
    fontWeight: "700",
    color: "#0F172A",
  },

  tagline: {
    marginTop: 8,
    fontSize: 16,
    color: "#64748B",
  },

  form: {
    width: "100%",
  },

  heading: {
    fontSize: 28,
    fontWeight: "700",
    color: "#0F172A",
  },

  description: {
    marginTop: 8,
    marginBottom: 28,
    fontSize: 15,
    color: "#64748B",
  },

  input: {
    height: 54,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    paddingHorizontal: 16,
    marginBottom: 14,
    backgroundColor: "#FFFFFF",
    fontSize: 16,
  },

  button: {
    height: 54,
    borderRadius: 12,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
  },

  buttonText: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "600",
  },

  registerText: {
    textAlign: "center",
    marginTop: 22,
    color: "#2563EB",
    fontSize: 15,
  },
});