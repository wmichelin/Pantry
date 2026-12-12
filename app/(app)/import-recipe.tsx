import { colors } from "../../components/theme";
import { showMessage } from "../../lib/db";
import { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth-context";
import type { ScrapedRecipe } from "../../lib/scrape-types";
import { scrapeRecipe, stagingRecipeScrapeAPIOrigin } from "../../lib/pantry-api";

export default function ImportRecipeScreen() {
  const { householdId } = useLocalSearchParams<{ householdId: string }>();
  const { session } = useAuth();
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const requestEpoch = useRef(0);
  const requestPending = useRef(false);

  useEffect(() => () => {
    requestEpoch.current++;
    requestPending.current = false;
  }, [householdId]);

  const handleImport = async () => {
    if (requestPending.current) return;
    const trimmed = url.trim();
    if (!trimmed) return;
    // Avoid wasting a scrape call on plain text / typos.
    try {
      if (!["http:", "https:"].includes(new URL(trimmed).protocol)) throw new Error();
    } catch {
      showMessage("Invalid URL", "Enter a full link starting with http:// or https://.");
      return;
    }
    requestPending.current = true;
    const currentRequest = ++requestEpoch.current;
    setLoading(true);

    let data: any;
    let error: { message?: string } | null = null;
    try {
      const apiURL = stagingRecipeScrapeAPIOrigin();
      if (apiURL) {
        data = await scrapeRecipe(apiURL, session!.access_token, householdId, trimmed);
      } else {
        const legacy = await supabase.functions.invoke("scrape-recipe", {
          body: { url: trimmed }, headers: { Authorization: `Bearer ${session!.access_token}` },
        });
        data = legacy.data;
        error = legacy.error;
      }
    } catch (caught) {
      error = { message: caught instanceof Error ? caught.message : "Could not scrape that URL." };
    }

    if (currentRequest !== requestEpoch.current) return;
    requestPending.current = false;
    setLoading(false);

    if (error || !data || data.error) {
      showMessage("Import failed", error?.message ?? data?.error ?? "Could not scrape that URL.");
      return;
    }

    if (data.type === "board") {
      const recipes: ScrapedRecipe[] = data.recipes ?? [];
      if (recipes.length === 0) {
        showMessage("Nothing found", "No recipes could be extracted from that board. Pinterest may have blocked the request.");
        return;
      }
      router.push({
        pathname: "/(app)/review-board",
        params: {
          householdId,
          recipesJson: JSON.stringify(recipes),
        },
      });
    } else {
      const recipe: ScrapedRecipe | undefined = data.recipe;
      if (!recipe) {
        showMessage("Nothing found", "No recipe could be extracted from that URL.");
        return;
      }
      router.push({
        pathname: "/(app)/review-recipe",
        params: {
          householdId,
          recipeJson: JSON.stringify(recipe),
        },
      });
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Text style={styles.label}>Recipe or Pinterest URL</Text>
      <TextInput
        style={styles.input}
        placeholder="https://..."
        value={url}
        onChangeText={setUrl}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        autoFocus
        multiline={false}
      />
      <Text style={styles.hint}>
        Paste a recipe URL, a Pinterest pin, or a Pinterest board URL to import all recipes at once.
      </Text>

      <Pressable
        style={[styles.button, (loading || !url.trim()) && styles.buttonDisabled]}
        onPress={handleImport}
        disabled={loading || !url.trim()}
      >
        {loading ? (
          <View style={styles.buttonRow}>
            <ActivityIndicator color="#fff" style={{ marginRight: 8 }} />
            <Text style={styles.buttonText}>Scraping...</Text>
          </View>
        ) : (
          <Text style={styles.buttonText}>Import</Text>
        )}
      </Pressable>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
    backgroundColor: "#fff",
  },
  label: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 8,
    marginTop: 16,
  },
  input: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    padding: 14,
    fontSize: 15,
    backgroundColor: "#fafafa",
  },
  hint: {
    fontSize: 13,
    color: "#999",
    marginTop: 8,
    lineHeight: 18,
  },
  button: {
    backgroundColor: colors.green,
    borderRadius: 8,
    padding: 16,
    alignItems: "center",
    marginTop: 24,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  buttonRow: {
    flexDirection: "row",
    alignItems: "center",
  },
});
