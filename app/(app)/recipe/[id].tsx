import { colors, serif } from "../../../components/theme";
import { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  Pressable,
  Image,
  Linking,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { supabase } from "../../../lib/supabase";
import { useAuth } from "../../../lib/auth-context";
import { LoadError } from "../../../components/LoadError";
import { errorMessage, showError, throwOnError } from "../../../lib/db";
import { formatQuantity } from "../../../lib/format-quantity";
import TagEditor from "../../../components/TagEditor";
import { recipeAPI, stagingRecipeManagementAPIOrigin } from "../../../lib/recipe-api";
import { queueAPI, stagingQueueAPIOrigin } from "../../../lib/queue-api";

type Recipe = {
  id: string;
  title: string;
  created_at: string;
  source_type: string | null;
  household_id: string;
  source_url: string | null;
  image_url: string | null;
  servings: number | null;
  prep_time_minutes: number | null;
  cook_time_minutes: number | null;
  instructions: string[] | null;
  tags: string[] | null;
};
type Ingredient = {
  id: string;
  name: string;
  quantity: number | null;
  unit: string | null;
};

export default function RecipeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user, session } = useAuth();
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [queued, setQueued] = useState(false);
  const [queueLoading, setQueueLoading] = useState(false);
  const [queueChecked, setQueueChecked] = useState(false);
  const [editingTags, setEditingTags] = useState<string[] | null>(null);
  const [savingTags, setSavingTags] = useState(false);
  const [allKnownTags, setAllKnownTags] = useState<string[]>([]);

  useEffect(() => {
    loadRecipe();
  }, [id, session?.access_token]);

  const loadRecipe = async () => {
    setLoadError("");
    setLoading(true);
    try {
      const apiURL = stagingRecipeManagementAPIOrigin();
      if (apiURL) {
        if (!session?.access_token) throw new Error("A valid Pantry session is required.");
        const api = recipeAPI(apiURL, session.access_token);
        const loaded = await api.get(id!);
        setRecipe(loaded.recipe);
        setIngredients(loaded.ingredients);
        const queueURL = stagingQueueAPIOrigin();
        const [qRes, rows] = await Promise.all([
          queueURL ? queueAPI(queueURL, session.access_token).list(loaded.recipe.household_id, id).then(rows => ({ data: rows[0] ?? null, error: null }))
            : supabase.from("week_queues").select("id").eq("household_id", loaded.recipe.household_id).eq("recipe_id", id).maybeSingle(),
          api.list(loaded.recipe.household_id),
        ]);
        if (qRes.error) throw qRes.error;
        setQueued(!!qRes.data);
        setQueueChecked(true);
        setAllKnownTags([...new Set(rows.flatMap(r => r.tags ?? []))].sort());
        return;
      }
      const [rRes, iRes] = await Promise.all([
        supabase
          .from("recipes")
          .select("id, title, created_at, source_type, source_url, household_id, image_url, servings, prep_time_minutes, cook_time_minutes, instructions, tags")
          .eq("id", id)
          .single(),
        supabase.from("recipe_ingredients").select("id, name, quantity, unit").eq("recipe_id", id),
      ]);

      if (rRes.error) throw rRes.error;
      if (iRes.error) throw iRes.error;
      setRecipe(rRes.data);
      const queueURL = stagingQueueAPIOrigin();
      const [qRes, tRes] = await Promise.all([
        queueURL ? queueAPI(queueURL, session?.access_token ?? "").list(rRes.data.household_id, id).then(rows => ({ data: rows[0] ?? null, error: null })) : supabase
          .from("week_queues")
          .select("id")
          .eq("household_id", rRes.data.household_id)
          .eq("recipe_id", id)
          .maybeSingle(),
        supabase
          .from("recipes")
          .select("tags")
          .eq("household_id", rRes.data.household_id),
      ]);
      if (qRes.error) throw qRes.error;
      if (tRes.error) throw tRes.error;
      setQueued(!!qRes.data);
      setQueueChecked(true);
      if (tRes.data) {
        setAllKnownTags([...new Set(tRes.data.flatMap((r) => r.tags ?? []))].sort());
      }
      if (iRes.data) setIngredients(iRes.data);
    } catch (err) {
      setLoadError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!recipe) return;
    try {
      const apiURL = stagingRecipeManagementAPIOrigin();
      if (apiURL) {
        if (!session?.access_token) throw new Error("A valid Pantry session is required.");
        await recipeAPI(apiURL, session.access_token).delete(id!);
      } else {
        // ON DELETE CASCADE keeps recipe and ingredients together if the delete fails.
        throwOnError(await supabase.from("recipes").delete().eq("id", id).select("id").single());
      }
      router.replace({ pathname: "/(app)/household", params: { id: recipe.household_id } });
    } catch (err) {
      setConfirmDelete(false);
      showError("Couldn't delete recipe", err);
    }
  };

  const handleQueueToggle = async () => {
    if (!recipe) return;
    setQueueLoading(true);
    try {
      const queueURL = stagingQueueAPIOrigin();
      if (queueURL) {
        if (!session?.access_token) throw new Error("A valid Pantry session is required.");
        await queueAPI(queueURL, session.access_token).setQueued(recipe.household_id, recipe.id, !queued);
        setQueued(!queued);
        return;
      }
      if (queued) {
        throwOnError(
          await supabase
            .from("week_queues")
            .delete()
            .eq("household_id", recipe.household_id)
            .eq("recipe_id", recipe.id)
        );
        setQueued(false);
      } else {
        throwOnError(
          await supabase.from("week_queues").insert({
            household_id: recipe.household_id,
            recipe_id: recipe.id,
            added_by: user!.id,
          })
        );
        setQueued(true);
      }
    } catch (err) {
      showError("Couldn't update the queue", err);
    } finally {
      setQueueLoading(false);
    }
  };

  const handleSaveTags = async () => {
    if (editingTags === null) return;
    setSavingTags(true);
    try {
      const apiURL = stagingRecipeManagementAPIOrigin();
      if (apiURL) {
        if (!session?.access_token) throw new Error("A valid Pantry session is required.");
        await recipeAPI(apiURL, session.access_token).updateTags(id!, editingTags);
      } else {
        throwOnError(await supabase.from("recipes").update({ tags: editingTags }).eq("id", id));
      }
      setRecipe((prev) => (prev ? { ...prev, tags: editingTags } : prev));
      setEditingTags(null);
    } catch (err) {
      showError("Couldn't save tags", err);
    } finally {
      setSavingTags(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (loadError) return <LoadError title="Couldn’t load this recipe" message={loadError} retry={loadRecipe} />;

  if (!recipe) {
    return (
      <View style={styles.center}>
        <Text>Recipe not found.</Text>
      </View>
    );
  }

  const isImported = recipe.source_type === "url" || recipe.source_type === "pinterest_pin";

  const extractStepText = (step: string): string => {
    try {
      const parsed = JSON.parse(step);
      if (parsed && typeof parsed.text === "string") return parsed.text;
    } catch {}
    const m = step.match(/['"]text['"]\s*:\s*['"](.+)/s);
    if (m) return m[1].replace(/['"]\s*[,}]?\s*$/, "").trim();
    return step;
  };

  const formatIngredient = (ing: Ingredient) => {
    const parts: string[] = [];
    if (ing.quantity) parts.push(formatQuantity(ing.quantity));
    if (ing.unit) parts.push(ing.unit);
    parts.push(ing.name);
    return parts.join(" ");
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {recipe.image_url && (
        <Image source={{ uri: recipe.image_url }} style={styles.image} />
      )}

      <Text style={styles.title}>{recipe.title}</Text>

      {recipe.source_url && /^https?:\/\//i.test(recipe.source_url) && (
        <Pressable onPress={() => Linking.openURL(recipe.source_url!).catch(err => showError("Couldn’t open link", err))}>
          <Text style={styles.sourceLink}>View original recipe ↗</Text>
        </Pressable>
      )}

      {!!(recipe.servings || recipe.prep_time_minutes || recipe.cook_time_minutes) && (
        <View style={styles.metaRow}>
          {!!recipe.servings && (
            <Text style={styles.meta}>🍽 {recipe.servings} servings</Text>
          )}
          {!!recipe.prep_time_minutes && (
            <Text style={styles.meta}>⏱ {recipe.prep_time_minutes}m prep</Text>
          )}
          {!!recipe.cook_time_minutes && (
            <Text style={styles.meta}>🔥 {recipe.cook_time_minutes}m cook</Text>
          )}
        </View>
      )}

      <View style={styles.tagsSection}>
        {editingTags !== null ? (
          <View style={styles.tagEditorWrap}>
            <TagEditor
              activeTags={editingTags}
              suggestedTags={allKnownTags}
              onChange={setEditingTags}
            />
            <View style={styles.tagEditActions}>
              <Pressable
                style={[styles.saveTagsButton, savingTags && styles.buttonDisabled]}
                onPress={handleSaveTags}
                disabled={savingTags}
              >
                <Text style={styles.saveTagsText}>{savingTags ? "Saving…" : "Save"}</Text>
              </Pressable>
              <Pressable onPress={() => setEditingTags(null)}>
                <Text style={styles.cancelTagsText}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.tagsRow}>
            <View style={styles.tags}>
              {recipe.tags && recipe.tags.length > 0 ? (
                recipe.tags.map((tag) => (
                  <View key={tag} style={styles.tag}>
                    <Text style={styles.tagText}>{tag}</Text>
                  </View>
                ))
              ) : (
                <Text style={styles.noTagsHint}>No tags</Text>
              )}
            </View>
            <Pressable onPress={() => setEditingTags(recipe.tags ?? [])}>
              <Text style={styles.editTagsLink}>Edit tags</Text>
            </Pressable>
          </View>
        )}
      </View>

      {queueChecked && (
        <Pressable
          style={[styles.queueButton, queued && styles.queueButtonActive]}
          onPress={handleQueueToggle}
          disabled={queueLoading}
        >
          <Text style={[styles.queueButtonText, queued && styles.queueButtonTextActive]}>
            {queued ? "✓ In queue" : "+ Add to queue"}
          </Text>
        </Pressable>
      )}

      <Text style={styles.sectionTitle}>
        Ingredients ({ingredients.length})
      </Text>
      {ingredients.length === 0 ? (
        <Text style={styles.emptyText}>
          {isImported
            ? "No ingredients were found when this recipe was imported."
            : "No ingredients added yet."}
        </Text>
      ) : (
        ingredients.map((item) => (
          <View key={item.id} style={styles.row}>
            <Text style={styles.bullet}>{"\u2022"}</Text>
            <Text style={styles.rowText}>{formatIngredient(item)}</Text>
          </View>
        ))
      )}

      {recipe.instructions && recipe.instructions.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>Instructions</Text>
          {recipe.instructions.map((step, i) => (
            <View key={i} style={styles.row}>
              <Text style={styles.stepNumber}>{i + 1}.</Text>
              <Text style={styles.rowText}>{extractStepText(step)}</Text>
            </View>
          ))}
        </>
      )}

      {confirmDelete ? (
        <View style={styles.confirmRow}>
          <Text style={styles.confirmText}>Delete this recipe?</Text>
          <View style={styles.confirmButtons}>
            <Pressable onPress={handleDelete}>
              <Text style={styles.deleteText}>Yes, delete</Text>
            </Pressable>
            <Pressable onPress={() => setConfirmDelete(false)}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable style={styles.deleteButton} onPress={() => setConfirmDelete(true)}>
          <Text style={styles.deleteText}>Delete Recipe</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  container: {
    flex: 1,
    backgroundColor: "#fff",
  },
  content: {
    maxWidth: 760, alignSelf: "center", width: "100%",
    paddingBottom: 48,
  },
  image: {
    width: "100%",
    height: 220,
    backgroundColor: "#eee",
    marginBottom: 16,
  },
  title: {
    fontSize: 30, fontFamily: serif, color: colors.ink, marginTop: 14,
    fontWeight: "700",
    marginBottom: 12,
    paddingHorizontal: 24,
  },
  sourceLink: {
    fontSize: 14,
    color: colors.green,
    paddingHorizontal: 24,
    marginBottom: 12,
  },
  metaRow: {
    flexDirection: "row",
    gap: 16,
    flexWrap: "wrap",
    paddingHorizontal: 24,
    marginBottom: 12,
  },
  meta: {
    fontSize: 14,
    color: colors.muted,
  },
  tagsSection: {
    paddingHorizontal: 24,
    marginBottom: 12,
  },
  tagsRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  tags: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    flex: 1,
  },
  noTagsHint: {
    fontSize: 12,
    color: "#bbb",
  },
  editTagsLink: {
    fontSize: 12,
    color: colors.green,
    fontWeight: "600",
    marginLeft: 8,
    marginTop: 2,
  },
  tagEditorWrap: {
    // TagEditor has no built-in padding; section provides horizontal padding
  },
  tagEditActions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 12,
    alignItems: "center",
  },
  saveTagsButton: {
    backgroundColor: colors.green,
    borderRadius: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  saveTagsText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 14,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  cancelTagsText: {
    fontSize: 14,
    color: colors.muted,
  },
  tag: {
    backgroundColor: colors.mint,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  tagText: {
    fontSize: 12,
    color: colors.green,
    fontWeight: "600",
  },
  queueButton: {
    marginHorizontal: 24,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.green,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center",
  },
  queueButtonActive: {
    backgroundColor: colors.green,
  },
  queueButtonText: {
    color: colors.green,
    fontWeight: "600",
    fontSize: 15,
  },
  queueButtonTextActive: {
    color: "#fff",
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 12,
    marginTop: 24,
    paddingHorizontal: 24,
  },
  emptyText: {
    color: colors.muted,
    paddingHorizontal: 24,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingVertical: 6,
    paddingHorizontal: 24,
    gap: 8,
  },
  bullet: {
    fontSize: 16,
    color: colors.green,
    marginTop: 2,
  },
  stepNumber: {
    fontSize: 15,
    color: colors.green,
    fontWeight: "600",
    marginTop: 2,
    minWidth: 20,
  },
  rowText: {
    fontSize: 15,
    flex: 1,
    lineHeight: 22,
  },
  deleteButton: {
    marginTop: 40,
    alignSelf: "center",
  },
  deleteText: {
    color: colors.danger,
    fontSize: 14,
  },
  confirmRow: {
    marginTop: 40,
    alignItems: "center",
    gap: 12,
  },
  confirmText: {
    fontSize: 14,
    color: colors.ink,
  },
  confirmButtons: {
    flexDirection: "row",
    gap: 24,
  },
  cancelText: {
    fontSize: 14,
    color: colors.muted,
  },
});
