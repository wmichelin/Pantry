import { useRef, useState, useCallback, useMemo, useEffect } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Modal,
  TextInput,
  useWindowDimensions,
  Image,
} from "react-native";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { useAuth } from "../../lib/auth-context";
import { supabase } from "../../lib/supabase";
import { errorMessage, showError, throwOnError } from "../../lib/db";
import Feather from "@expo/vector-icons/Feather";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, layout, serif } from "../../components/theme";
import { LoadError } from "../../components/LoadError";
import TagEditor from "../../components/TagEditor";
import { recipeAPI, stagingRecipeManagementAPIOrigin } from "../../lib/recipe-api";
import { queueAPI, stagingQueueAPIOrigin } from "../../lib/queue-api";
import { createPantryAPIClient } from "../../lib/pantry-api";

type Recipe = { id: string; title: string; tags: string[] | null };
type Household = { id: string; name: string };
type QueueEntry = {
  id: string;
  recipe_id: string;
  recipes: { id: string; title: string };
};

export default function HouseholdScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, session } = useAuth();
  const router = useRouter();
  const wide = useWindowDimensions().width >= 840;
  const [loadError, setLoadError] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const request = useRef(0);
  const [household, setHousehold] = useState<Household | null>(null);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedTags, setExpandedTags] = useState<Set<string>>(new Set());
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [editingTags, setEditingTags] = useState<string[]>([]);
  const [savingTags, setSavingTags] = useState(false);
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Recipe[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [queueEntries, setQueueEntries] = useState<QueueEntry[]>([]);

  const queuedIds = useMemo(
    () => new Set(queueEntries.map((e) => e.recipe_id)),
    [queueEntries]
  );
  const queueCount = queueEntries.length;

  const loadData = useCallback(async () => {
    const version = ++request.current;
    if (!id) {
      setLoadError("Missing household. Reopen Pantry from the home screen.");
      setLoading(false);
      return;
    }
    try {
      const apiURL = stagingRecipeManagementAPIOrigin();
      const queueURL = stagingQueueAPIOrigin();
      if (apiURL && !session?.access_token) throw new Error("A valid Pantry session is required.");
      if (queueURL && !session?.access_token) throw new Error("A valid Pantry session is required.");
      const [hRes, rRes, qRes] = await Promise.all([
        apiURL
          ? createPantryAPIClient(apiURL, session!.access_token, undefined, "connect").listHouseholds()
            .then(rows => ({ data: rows.find(row => row.id === id) ?? null, error: null }))
          : supabase.from("households").select("id, name").eq("id", id).single(),
        apiURL ? recipeAPI(apiURL, session!.access_token).list(id).then(data => ({ data, error: null }))
          : supabase.from("recipes").select("id, title, tags").eq("household_id", id).order("created_at", { ascending: false }),
        queueURL ? queueAPI(queueURL, session!.access_token).list(id).then(data => ({ data, error: null })) : supabase
          .from("week_queues")
          .select("id, recipe_id, recipes(id, title)")
          .eq("household_id", id)
          .order("created_at", { ascending: true }),
      ]);
      if (version !== request.current) return;
      if (hRes.error) throw hRes.error;
      if (!hRes.data) throw new Error("Household not found.");
      if (rRes.error) throw rRes.error;
      if (qRes.error) throw qRes.error;
      setLoadError("");
      setHousehold(hRes.data);
      if (rRes.data) setRecipes(rRes.data);
      // recipe_id -> recipes is to-one; runtime is a single object despite inference.
      setQueueEntries((qRes.data as unknown as QueueEntry[]) ?? []);
    } catch (err) {
      if (version === request.current) setLoadError(errorMessage(err));
    } finally {
      if (version === request.current) setLoading(false);
    }
  }, [id, session?.access_token]);

  useFocusEffect(
    useCallback(() => {
      loadData();
      return () => { request.current++; };
    }, [loadData])
  );

  const allKnownTags = useMemo(
    () => [...new Set(recipes.flatMap((r) => r.tags ?? []))].sort(),
    [recipes]
  );

  const saveTagEdit = async () => {
    if (!editingRecipe) return;
    setSavingTags(true);
    try {
      const apiURL = stagingRecipeManagementAPIOrigin();
      if (apiURL) {
        if (!session?.access_token) throw new Error("A valid Pantry session is required.");
        await recipeAPI(apiURL, session.access_token).updateTags(editingRecipe.id, editingTags);
      } else {
        throwOnError(await supabase.from("recipes").update({ tags: editingTags }).eq("id", editingRecipe.id));
      }
      setRecipes((prev) =>
        prev.map((r) => (r.id === editingRecipe.id ? { ...r, tags: editingTags } : r))
      );
      setEditingRecipe(null);
    } catch (err) {
      // Keep the modal open so the edit isn't lost.
      showError("Couldn't save tags", err);
    } finally {
      setSavingTags(false);
    }
  };

  const handleQueueToggle = async (recipe: Recipe) => {
    if (!id || !user || pending) return;
    const wasQueued = queuedIds.has(recipe.id);
    setPending(recipe.id);
    try {
      const queueURL = stagingQueueAPIOrigin();
      if (queueURL) {
        if (!session?.access_token) throw new Error("A valid Pantry session is required.");
        await queueAPI(queueURL, session.access_token).setQueued(id, recipe.id, !wasQueued);
      } else if (wasQueued) {
        throwOnError(await supabase.from("week_queues").delete().eq("household_id", id).eq("recipe_id", recipe.id));
      } else {
        throwOnError(await supabase.from("week_queues").insert({
          household_id: id, recipe_id: recipe.id, added_by: user.id,
        }));
      }
      // Apply only the confirmed change. A full refetch can race the next tap.
      setQueueEntries(prev => wasQueued
        ? prev.filter(e => e.recipe_id !== recipe.id)
        : [...prev.filter(e => e.recipe_id !== recipe.id), {
            id: recipe.id, recipe_id: recipe.id, recipes: { id: recipe.id, title: recipe.title },
          }]);
    } catch (error) {
      showError("Couldn’t update the queue", error);
    } finally {
      setPending(null);
    }
  };

  useEffect(() => {
    if (!query.trim()) {
      setSearching(false);
      setSearchResults([]);
      setSearchError(null);
      return;
    }
    let cancelled = false;
    setSearching(true);
    setSearchError(null);
    const timer = setTimeout(async () => {
      const q = query.trim().toLowerCase();
      const titleMatches = recipes.filter((r) => r.title.toLowerCase().includes(q));
      const titleMatchIds = new Set(titleMatches.map((r) => r.id));
      const recipeIds = recipes.map((r) => r.id);
      const apiURL = stagingRecipeManagementAPIOrigin();
      if (apiURL && recipeIds.length > 0) {
        try {
          if (!session?.access_token || !id) throw new Error("A valid Pantry session is required.");
          const matches = await recipeAPI(apiURL, session.access_token).searchIngredients(id, q);
          if (cancelled) return;
          const ids = new Set([...titleMatchIds, ...matches]);
          setSearchResults(recipes.filter(r => ids.has(r.id)));
        } catch (error) {
          if (cancelled) return;
          setSearchResults(titleMatches);
          setSearchError(`Couldn't search ingredients: ${errorMessage(error)}`);
        }
        if (!cancelled) setSearching(false);
        return;
      }
      if (recipeIds.length > 0) {
        const { data, error } = await supabase
          .from("recipe_ingredients")
          .select("recipe_id")
          .ilike("name", `%${q}%`)
          .in("recipe_id", recipeIds);
        if (cancelled) return;
        if (error) {
          // Title matching is local and remains useful, but never present it as
          // a complete ingredient search when the required query failed.
          setSearchResults(titleMatches);
          setSearchError(`Couldn't search ingredients: ${errorMessage(error)}`);
          setSearching(false);
          return;
        }
        const ingredientMatchIds = new Set((data ?? []).map((r) => r.recipe_id));
        const allMatchIds = new Set([...titleMatchIds, ...ingredientMatchIds]);
        setSearchResults(recipes.filter((r) => allMatchIds.has(r.id)));
      } else {
        setSearchResults(titleMatches);
      }
      if (!cancelled) setSearching(false);
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, recipes, id, session?.access_token]);

  const taggedSections = useMemo(() => {
    const map = new Map<string, Recipe[]>();
    for (const recipe of recipes) {
      const tags = recipe.tags && recipe.tags.length > 0 ? recipe.tags : ["Untagged"];
      for (const tag of tags) {
        if (!map.has(tag)) map.set(tag, []);
        map.get(tag)!.push(recipe);
      }
    }
    const sections: { tag: string; recipes: Recipe[] }[] = [];
    for (const [tag, items] of map) {
      if (tag !== "Untagged") sections.push({ tag, recipes: items });
    }
    if (map.has("Untagged")) sections.push({ tag: "Untagged", recipes: map.get("Untagged")! });
    return sections;
  }, [recipes]);

  const toggleTag = (tag: string) => {
    setExpandedTags((prev) => {
      const next = new Set(prev);
      next.has(tag) ? next.delete(tag) : next.add(tag);
      return next;
    });
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (loadError) {
    return <LoadError title="Couldn’t load this household" message={loadError}
      retry={() => { setLoading(true); void loadData(); }} />;
  }

  const openRecipe = (recipeId: string) =>
    router.push({ pathname: "/(app)/recipe/[id]", params: { id: recipeId } });

  const queueButton = (recipe: Recipe, inPlan = false) => {
    const queued = queuedIds.has(recipe.id);
    const label = queued ? "Remove from this week" : "Add to this week";
    const color = inPlan ? colors.accent : colors.green;
    return (
      <Pressable style={styles.queueToggle} accessibilityRole="button"
        accessibilityLabel={label + ", " + recipe.title} disabled={!!pending}
        onPress={() => handleQueueToggle(recipe)}>
        {pending === recipe.id ? <ActivityIndicator color={color} /> :
          <Feather name={inPlan ? "minus-circle" : queued ? "check-circle" : "plus-circle"} size={23} color={color} />}
      </Pressable>
    );
  };

  const recipeRow = (recipe: Recipe) => (
    <View key={recipe.id} style={styles.recipeRow}>
      <View style={{ flex: 1 }}>
        <Pressable onPress={() => openRecipe(recipe.id)} accessibilityRole="button">
          <Text style={styles.recipeTitle}>{recipe.title}</Text>
        </Pressable>
        <Pressable onPress={() => {
          setEditingRecipe(recipe);
          setEditingTags(recipe.tags ?? []);
        }} accessibilityRole="button" accessibilityLabel={"Edit tags for " + recipe.title}>
          <Text style={styles.tags}>{recipe.tags?.join("  ·  ") || "+ add tags"}</Text>
        </Pressable>
      </View>
      {queueButton(recipe)}
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets>
        <View style={styles.headerRow}>
          <Image source={require("../../assets/icon.png")} style={styles.logo} />
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>PANTRY</Text>
            <Text accessibilityRole="header" style={styles.householdName}>{household?.name}</Text>
          </View>
          <Pressable accessibilityLabel="Edit household" accessibilityRole="button" style={styles.settings}
            onPress={() => router.push({ pathname: "/(app)/household-edit", params: { id } })}>
            <Feather name="settings" size={21} color={colors.pine} />
          </Pressable>
        </View>
        <View style={[styles.columns, wide && styles.wide]}>
          <View style={[styles.weekSection, wide && { flex: 4 }]}>
            <View style={styles.between}>
              <Text style={styles.weekCount}>{queueCount} {queueCount === 1 ? "MEAL" : "MEALS"}</Text>
              <Pressable onPress={() => router.push({ pathname: "/(app)/week-queue", params: { householdId: id } })}
                accessibilityRole="button" hitSlop={10}>
                <Text style={styles.manageLink}>Manage →</Text>
              </Pressable>
            </View>
            <Text style={styles.weekTitle}>This week</Text>
            {queueCount === 0 && <Text style={styles.weekEmpty}>Tap the plus beside a recipe to plan a meal. You can add groceries anytime.</Text>}
            {queueEntries.map(entry => {
              const title = entry.recipes?.title || "Unavailable recipe";
              return (
                <View key={entry.id} style={styles.weekRow}>
                  <Pressable style={{ flex: 1 }} accessibilityRole="button" onPress={() => openRecipe(entry.recipe_id)}>
                    <Text style={styles.weekRowTitle}>{title}</Text>
                  </Pressable>
                  {queueButton({ id: entry.recipe_id, title, tags: null }, true)}
                </View>
              );
            })}
            <Pressable style={styles.shoppingButton} accessibilityRole="button"
              onPress={() => router.push({ pathname: "/(app)/shopping-list", params: { householdId: id } })}>
              <Feather name="shopping-bag" size={19} color={colors.ink} />
              <Text style={styles.shoppingButtonText}>Shopping List</Text>
            </Pressable>
          </View>

          <View style={wide && { flex: 6 }}>
            <View style={styles.between}>
              <Text style={styles.sectionTitle}>Recipes ({recipes.length})</Text>
              <View style={styles.recipeActions}>
                <Pressable style={[styles.actionButton, styles.importButton]} accessibilityRole="button"
                  onPress={() => router.push({ pathname: "/(app)/import-recipe", params: { householdId: id } })}>
                  <Text style={styles.importButtonText}>↓ Import</Text>
                </Pressable>
                <Pressable style={styles.actionButton} accessibilityRole="button"
                  onPress={() => router.push({ pathname: "/(app)/create-recipe", params: { householdId: id } })}>
                  <Text style={styles.addButtonText}>+ Add</Text>
                </Pressable>
              </View>
            </View>
            <View style={styles.searchBar}>
              <Feather name="search" size={18} color={colors.muted} />
              <TextInput style={styles.searchInput} placeholder="Search by title or ingredient…"
                accessibilityLabel="Search recipes" placeholderTextColor={colors.muted}
                value={query} onChangeText={setQuery} autoCorrect={false} autoCapitalize="none" />
              {!!query && <Pressable accessibilityLabel="Clear search" accessibilityRole="button"
                onPress={() => setQuery("")} hitSlop={10}>
                <Feather name="x-circle" size={19} color={colors.muted} />
              </Pressable>}
            </View>
            {searchError && <Text style={styles.searchError}>{searchError}</Text>}
            {query.trim() ? (
              searching ? <ActivityIndicator color={colors.green} style={{ marginTop: 24 }} /> :
              searchResults.length ? searchResults.map(recipeRow) :
              !searchError && <Text style={styles.emptyText}>No recipes found.</Text>
            ) : recipes.length === 0 ? (
              <Text style={styles.emptyText}>Import a recipe from a link or add your first recipe by hand.</Text>
            ) : (
              taggedSections.map(({ tag, recipes: sectionRecipes }) => {
                const expanded = expandedTags.has(tag);
                return (
                  <View key={tag} style={styles.group}>
                    <Pressable style={styles.tagHeader} onPress={() => toggleTag(tag)}
                      accessibilityRole="button" accessibilityState={{ expanded }}>
                      <Text style={styles.tagHeaderText}>{tag}</Text>
                      <Text style={styles.count}>{sectionRecipes.length}</Text>
                      <Feather name={expanded ? "chevron-down" : "chevron-right"} size={19} color={colors.muted} />
                    </Pressable>
                    {expanded && sectionRecipes.map(recipeRow)}
                  </View>
                );
              })
            )}
            <Pressable style={styles.ingredientsLink} accessibilityRole="button"
              onPress={() => router.push({ pathname: "/(app)/ingredients", params: { householdId: id } })}>
              <Text style={styles.ingredientsLinkText}>Ingredients catalog →</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
      <Modal
        visible={editingRecipe !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setEditingRecipe(null)}
      >
        <View style={styles.modalOverlay}>
          <ScrollView style={styles.modalSheet} keyboardShouldPersistTaps="handled">
            <Text style={styles.modalTitle}>Edit Tags</Text>
            {editingRecipe && (
              <Text style={styles.modalSubtitle} numberOfLines={1}>
                {editingRecipe.title}
              </Text>
            )}
            <TagEditor
              activeTags={editingTags}
              suggestedTags={allKnownTags}
              onChange={setEditingTags}
            />
            <View style={styles.modalActions}>
              <Pressable
                style={[styles.modalSave, savingTags && styles.buttonDisabled]}
                onPress={saveTagEdit}
                disabled={savingTags}
              >
                {savingTags ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.modalSaveText}>Save</Text>
                )}
              </Pressable>
              <Pressable style={styles.modalCancel} onPress={() => setEditingRecipe(null)}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  container: { flex: 1, backgroundColor: colors.paper },
  content: { padding: 18, paddingBottom: 48, width: "100%", maxWidth: 1120, alignSelf: "center" },
  headerRow: { flexDirection: "row", alignItems: "center", marginBottom: 24, gap: 12 },
  logo: { width: 50, height: 50, borderRadius: 14 },
  eyebrow: { fontSize: 11, color: colors.green, letterSpacing: 2, fontWeight: "700" },
  householdName: { fontSize: 27, fontFamily: serif, color: colors.ink, fontWeight: "bold" },
  settings: { width: 46, height: 46, backgroundColor: "white", borderRadius: 23, alignItems: "center",
    justifyContent: "center", borderWidth: 1, borderColor: colors.border },
  columns: { gap: 26 },
  wide: { flexDirection: "row", alignItems: "flex-start", gap: 36 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 },
  weekSection: { borderRadius: 22, backgroundColor: colors.pine, padding: 20 },
  weekTitle: { fontFamily: serif, fontSize: 32, color: colors.paper, marginTop: 7, marginBottom: 10 },
  weekCount: { fontSize: 12, color: colors.accent, fontWeight: "700", letterSpacing: 1.5 },
  manageLink: { fontSize: 15, color: colors.mint, fontWeight: "600" },
  weekEmpty: { fontSize: 15, color: colors.mint, lineHeight: 22 },
  weekRow: { flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderColor: "#407062" },
  weekRowTitle: { fontSize: 16, color: "white", paddingVertical: 12, lineHeight: 22 },
  shoppingButton: { marginTop: 16, backgroundColor: colors.accent, borderRadius: 12, padding: 14,
    alignItems: "center", gap: 9, flexDirection: "row", justifyContent: "center" },
  shoppingButtonText: { color: colors.ink, fontSize: 16, fontWeight: "700" },
  ingredientsLink: { marginTop: 14, paddingVertical: 14, alignItems: "center" },
  ingredientsLinkText: { fontSize: 15, fontWeight: "600", color: colors.green },
  sectionTitle: { fontFamily: serif, fontSize: 23, color: colors.ink, fontWeight: "bold" },
  recipeActions: { flexDirection: "row", gap: 8 },
  actionButton: { backgroundColor: colors.pine, borderRadius: 11, paddingHorizontal: 13, minHeight: 44, justifyContent: "center" },
  addButtonText: { color: "white", fontSize: 15, fontWeight: "600" },
  importButton: { backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.green },
  importButtonText: { color: colors.green, fontSize: 15, fontWeight: "600" },
  searchBar: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: colors.border,
    borderRadius: 12, paddingHorizontal: 14, gap: 10, marginVertical: 14, backgroundColor: "white" },
  searchInput: { flex: 1, minWidth: 0, minHeight: 48, color: colors.ink, fontSize: 16 },
  searchError: { color: colors.danger, marginTop: 4, fontSize: 14 },
  emptyText: { color: colors.muted, textAlign: "center", margin: 16, lineHeight: 22, fontSize: 16 },
  group: { marginBottom: 8, backgroundColor: "white", borderRadius: 14, borderWidth: 1, borderColor: colors.border },
  tagHeader: { flexDirection: "row", gap: 12, alignItems: "center", padding: 15 },
  tagHeaderText: { flex: 1, fontSize: 16, fontWeight: "600", color: colors.ink },
  count: { fontSize: 14, color: colors.muted },
  recipeRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14,
    paddingVertical: 9, borderTopWidth: 1, borderColor: colors.border },
  recipeTitle: { fontSize: 16, fontWeight: "600", color: colors.ink, paddingVertical: 5 },
  tags: { fontSize: 14, color: colors.green, paddingVertical: 5 },
  queueToggle: { width: 46, height: 46, alignItems: "center", justifyContent: "center" },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    ...layout.sheet,
    flexGrow: 0,
    maxHeight: "90%",
    backgroundColor: "#fff",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 24,
    paddingBottom: 40,
  },
  modalTitle: { fontSize: 18, fontWeight: "700", marginBottom: 4 },
  modalSubtitle: { fontSize: 14, color: colors.muted, marginBottom: 16 },
  modalActions: { marginTop: 24, gap: 12 },
  modalSave: {
    backgroundColor: colors.pine,
    borderRadius: 8,
    padding: 14,
    alignItems: "center",
  },
  buttonDisabled: { opacity: 0.6 },
  modalSaveText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  modalCancel: { alignItems: "center", paddingVertical: 8 },
  modalCancelText: { color: colors.muted, fontSize: 14 },
});
