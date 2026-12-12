import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text,
  TextInput, View, type TextInputProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Link } from "expo-router";
import Feather from "@expo/vector-icons/Feather";
import { FormView } from "./FormView";
import { colors, serif } from "./theme";
import { errorMessage } from "../lib/db";

const Submit = createContext<(() => void) | undefined>(undefined);

type FormProps = {
  title: string;
  description?: string;
  children?: ReactNode;
  submitLabel?: string;
  onSubmit?: () => Promise<void>;
  login?: boolean;
};

export function AuthForm({ title, description, children, submitLabel, onSubmit, login }: FormProps) {
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    if (!onSubmit || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      await onSubmit();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.center}>
        <View style={styles.brand}>
          <Image source={require("../assets/icon.png")} style={styles.logo} />
          <Text style={styles.wordmark}>Pantry</Text>
        </View>
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          {description && <Text style={styles.description}>{description}</Text>}
          <FormView onSubmit={submit}>
            <Submit.Provider value={submit}>{children}</Submit.Provider>
            {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
            {onSubmit && (
              <Pressable accessibilityRole="button" disabled={busy} onPress={submit}
                style={({ pressed }) => [styles.button, (busy || pressed) && styles.dim]}>
                {busy ? <ActivityIndicator color="white" /> : <Text style={styles.action}>{submitLabel}</Text>}
              </Pressable>
            )}
          </FormView>
          {login && <Link href="/(auth)/forgot-password" style={styles.link}>Forgot password?</Link>}
        </View>
        {login ? (
          <Link href="/(auth)/signup" style={styles.link}>New to Pantry? Create an account</Link>
        ) : (
          <Link href="/(auth)/login" replace style={styles.link}>Back to Sign In</Link>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

export function AuthField({ label, secureTextEntry, ...props }: TextInputProps & { label: string }) {
  const submit = useContext(Submit);
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.inputRow, focused && styles.focused]}>
        <TextInput
          accessibilityLabel={label} placeholderTextColor={colors.muted}
          style={styles.input} autoCapitalize="none" autoCorrect={false}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          onSubmitEditing={props.returnKeyType === "go" ? submit : undefined}
          secureTextEntry={secureTextEntry && !visible} {...props}
        />
        {secureTextEntry && (
          <Pressable accessibilityRole="button" accessibilityLabel={visible ? "Hide password" : "Show password"}
            style={styles.toggle} onPress={() => setVisible(!visible)}>
            <Feather name={visible ? "eye-off" : "eye"} size={19} color={colors.muted} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.paper },
  center: { flexGrow: 1, justifyContent: "center", alignItems: "center", padding: 18, gap: 16 },
  brand: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 10 },
  logo: { width: 54, height: 54, borderRadius: 15 },
  wordmark: { fontFamily: serif, fontSize: 43, letterSpacing: -1.6, color: colors.pine, fontWeight: "bold" },
  card: { width: "100%", maxWidth: 430, backgroundColor: "white", borderWidth: 1,
    borderColor: colors.border, borderRadius: 24, padding: 24 },
  title: { color: colors.ink, fontSize: 26, fontWeight: "700", letterSpacing: -0.6 },
  description: { color: colors.muted, fontSize: 16, lineHeight: 23, marginTop: 8 },
  field: { marginTop: 20, gap: 7 },
  label: { fontWeight: "600", color: colors.ink, fontSize: 15 },
  inputRow: { flexDirection: "row", alignItems: "center", borderRadius: 11, borderColor: "#b7c6be", borderWidth: 1 },
  focused: { borderColor: colors.green, backgroundColor: "#f8fcf9" },
  input: { minWidth: 0, flex: 1, minHeight: 50, color: colors.ink, fontSize: 16, paddingHorizontal: 14, paddingVertical: 12 },
  toggle: { minWidth: 46, minHeight: 46, alignItems: "center", justifyContent: "center" },
  button: { backgroundColor: colors.pine, borderRadius: 12, minHeight: 52, padding: 14,
    marginTop: 24, alignItems: "center", justifyContent: "center" },
  dim: { opacity: 0.7 },
  action: { fontSize: 17, fontWeight: "600", color: "white" },
  link: { color: colors.green, paddingVertical: 14, textAlign: "center", fontSize: 15, fontWeight: "600" },
  error: { marginTop: 12, color: colors.danger, lineHeight: 21 },
});
