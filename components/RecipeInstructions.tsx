import { StyleSheet, Text, View } from "react-native";
import { toInstructionBlocks } from "../lib/recipe-instructions";
import { colors } from "./theme";

export function RecipeInstructions({ instructions, preview = false }: {
  instructions: unknown;
  preview?: boolean;
}) {
  const blocks = toInstructionBlocks(instructions);
  if (!preview && blocks.length === 0) return null;

  return (
    <View style={!preview && styles.detail}>
      <Text accessibilityRole="header" style={[styles.title, preview && styles.previewTitle]}>
        Instructions
      </Text>
      {blocks.length === 0 && <Text style={styles.empty}>No instructions found.</Text>}
      {blocks.map((block, index) => block.type === "section" ? (
        <Text key={index} style={styles.section}>{block.title}</Text>
      ) : (
        <View key={index} style={styles.row}>
          <Text style={styles.number}>{block.number}.</Text>
          <Text style={styles.text}>{block.text}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  detail: { paddingHorizontal: 24 },
  title: { color: colors.ink, fontSize: 18, fontWeight: "600", marginTop: 24, marginBottom: 12 },
  previewTitle: { fontSize: 16, marginTop: 16, marginBottom: 8 },
  empty: { color: colors.muted },
  section: { color: colors.ink, fontSize: 16, fontWeight: "700", marginTop: 12, marginBottom: 2 },
  row: { flexDirection: "row", gap: 8, paddingVertical: 6 },
  number: { minWidth: 20, fontSize: 15, lineHeight: 22, fontWeight: "600", color: colors.green },
  text: { flex: 1, fontSize: 15, lineHeight: 22, color: colors.ink },
});
