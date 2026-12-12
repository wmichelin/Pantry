import { Pressable, StyleSheet, Text, View } from "react-native";
import Feather from "@expo/vector-icons/Feather";
import { colors, serif } from "./theme";

export function LoadError({ title, message, retry }: {
  title: string;
  message: string;
  retry: () => void;
}) {
  return (
    <View style={styles.center}>
      <Feather name="alert-circle" color={colors.danger} size={32} />
      <Text accessibilityRole="alert" style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
      <Pressable accessibilityRole="button" style={styles.action} onPress={retry}>
        <Text style={styles.label}>Try Again</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 28, gap: 14, backgroundColor: colors.paper },
  title: { color: colors.ink, fontFamily: serif, fontSize: 25, textAlign: "center" },
  message: { color: colors.muted, fontSize: 16, lineHeight: 23, textAlign: "center", maxWidth: 420 },
  action: { paddingVertical: 14, paddingHorizontal: 28, backgroundColor: colors.pine, borderRadius: 12 },
  label: { color: "white", fontWeight: "600", fontSize: 16 },
});
