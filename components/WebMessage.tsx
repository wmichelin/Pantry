import { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "./theme";

export function WebMessage() {
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const receive = (event: Event) => setNotice((event as CustomEvent).detail);
    window.addEventListener("pantry:notice", receive);
    return () => window.removeEventListener("pantry:notice", receive);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 10000);
    return () => clearTimeout(timer);
  }, [notice]);

  if (!notice) return null;
  return (
    <View style={styles.notice} accessibilityRole="alert">
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{notice.title}</Text>
        <Text style={styles.body}>{notice.message}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" onPress={() => setNotice(null)}>
        <Text style={styles.close}>×</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { position: "absolute", alignSelf: "center", bottom: 24, width: "94%", maxWidth: 460,
    backgroundColor: colors.ink, borderRadius: 14, flexDirection: "row", padding: 16, gap: 12 },
  title: { fontWeight: "700", fontSize: 16, color: "white" },
  body: { color: colors.paper, lineHeight: 20, marginTop: 4 },
  close: { color: "white", fontSize: 24, paddingHorizontal: 10 },
});
