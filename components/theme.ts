import { Platform, StyleSheet } from "react-native";

export const colors = {
  paper: "#faf8f1",
  ink: "#19382e",
  pine: "#164c3e",
  green: "#20654e",
  muted: "#586962",
  mint: "#e5f2e9",
  border: "#d7dfd7",
  accent: "#ffcc75",
  danger: "#ac352a",
};
export const serif = Platform.select({
  web: "Georgia, 'Times New Roman', serif",
  ios: "Georgia",
  default: "serif",
});

export const layout = StyleSheet.create({
  dialog: { width: "100%", alignSelf: "center", maxWidth: 480 },
  sheet: { width: "100%", alignSelf: "center", maxWidth: 560 },
});

export const form = StyleSheet.create({
  card: {
    padding: 24, margin: 16, backgroundColor: "white",
    borderWidth: 1, borderColor: colors.border, borderRadius: 22,
  },
  label: { fontSize: 16, color: colors.ink, fontWeight: "600", marginBottom: 8 },
  input: {
    minWidth: 0, borderWidth: 1, borderColor: "#b7c6be", borderRadius: 11,
    padding: 14, color: colors.ink, fontSize: 16, backgroundColor: "white",
  },
  button: {
    marginTop: 24, padding: 16, alignItems: "center",
    backgroundColor: colors.pine, borderRadius: 12,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: "white", fontSize: 16, fontWeight: "600" },
});
