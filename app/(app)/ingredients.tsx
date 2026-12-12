import { colors, layout } from "../../components/theme";
import { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Pressable,
  TextInput,
  Modal,
} from "react-native";
import { useLocalSearchParams, useFocusEffect, useNavigation, useRouter } from "expo-router";
import { errorMessage } from "../../lib/db";
import { activeCatalogSettingsAPI } from "../../lib/active-catalog-settings";
import { ConfirmAction } from "../../components/ConfirmAction";
import { useSettingsOperation } from "../../lib/use-settings-operation";
import {
  DEFAULT_INGREDIENT_CATEGORY,
  getIngredientCategory,
  type IngredientCategory,
  type IngredientCategoryId,
} from "../../lib/ingredient-categories";
import { listHouseholdAisles } from "../../lib/household-aisles";
import {
  ensureCatalogIngredient,
  listCatalogIngredients,
  seedCatalogFromRecipes,
  type CatalogIngredient,
} from "../../lib/ingredient-catalog";
import { normalizeIngredient } from "../../lib/normalize-ingredient";
import { supabase } from "../../lib/supabase";

export default function IngredientsScreen() {
  const { householdId } = useLocalSearchParams<{ householdId: string }>();
  return <HouseholdIngredients key={householdId} householdId={householdId} />;
}

function HouseholdIngredients({ householdId }: { householdId: string }) {
  const navigation = useNavigation();
  const router = useRouter();
  const [items, setItems] = useState<CatalogIngredient[]>([]);
  const [aisles, setAisles] = useState<IngredientCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [filter, setFilter] = useState("");
  const [editing, setEditing] = useState<CatalogIngredient | null>(null);
  const [editName, setEditName] = useState("");
  const [editCategory, setEditCategory] = useState<IngredientCategoryId>(
    DEFAULT_INGREDIENT_CATEGORY
  );
  const [savingEdit, setSavingEdit] = useState(false);
  const [removing, setRemoving] = useState<CatalogIngredient | null>(null);
  const [notice, setNotice] = useState("");
  const operation = useSettingsOperation();
  const { pending, epoch } = operation;

  useEffect(() => {
    navigation.setOptions({
      headerLeft: () => (
        <Pressable
          onPress={() => {
            if (householdId) {
              router.replace({
                pathname: "/(app)/household",
                params: { id: householdId },
              });
              return;
            }
            if (router.canGoBack()) router.back();
          }}
          style={{ paddingHorizontal: 16, paddingVertical: 8 }}
          accessibilityRole="button"
          accessibilityLabel="Back to household"
        >
          <Text style={{ color: colors.green, fontSize: 16, fontWeight: "600" }}>
            ‹ Back
          </Text>
        </Pressable>
      ),
    });
  }, [householdId, navigation, router]);

  const load = useCallback(async (duringMutation = false) => {
    if (!householdId) return;
    if (pending.current && !duringMutation) return;
    const version = ++epoch.current;
    try {
      const [list, householdAisles] = await Promise.all([
        listCatalogIngredients(householdId),
        listHouseholdAisles(householdId),
      ]);
      if (version === epoch.current) { setItems(list); setAisles(householdAisles); return true; }
    } catch (err) {
      if (version === epoch.current) setNotice(errorMessage(err));
    } finally {
      if (version === epoch.current) setLoading(false);
    }
  }, [householdId, pending, epoch]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const addIngredient = async () => {
    if (!householdId || !newName.trim() || !operation.begin()) return;
    setNotice("");
    setAdding(true);
    try {
      const row = await ensureCatalogIngredient(householdId, newName);
      if (!row) {
        setNotice("Enter a valid ingredient name.");
        return;
      }
      setNewName("");
      await load(true);
    } catch (err) {
      setNotice(errorMessage(err));
    } finally {
      setAdding(false);
      operation.end();
    }
  };

  const seedFromRecipes = async () => {
    if (!householdId || !operation.begin()) return;
    setNotice("");
    setSeeding(true);
    try {
      const n = await seedCatalogFromRecipes(householdId);
      if (await load(true)) setNotice(
        n === 0
          ? "No new names — catalog already has everything from your recipes."
          : `Added ${n} ingredient${n === 1 ? "" : "s"} from recipes.`
      );
    } catch (err) {
      setNotice(errorMessage(err));
    } finally {
      setSeeding(false);
      operation.end();
    }
  };

  const openEdit = (item: CatalogIngredient) => {
    setNotice("");
    setEditing(item);
    setEditName(item.display_name);
    setEditCategory(item.category);
  };

  const saveEdit = async () => {
    if (!editing || !householdId || !editName.trim() || !operation.begin()) return;
    setNotice("");
    setSavingEdit(true);
    try {
      const api = await activeCatalogSettingsAPI();
      if (api) await api.update(householdId, editing.id, editName, editCategory);
      else {
      const { error } = await supabase
        .from("ingredient_metadata")
        .update({
          display_name: editName.trim(),
          category: editCategory,
        })
        .eq("id", editing.id);
      if (error) throw error;
      }
      setEditing(null);
      await load(true);
    } catch (err) {
      setNotice(errorMessage(err));
    } finally {
      setSavingEdit(false);
      operation.end();
    }
  };

  const deleteIngredient = async () => {
    if (!householdId || !removing || !operation.begin()) return;
    setNotice("");
    try {
      const api = await activeCatalogSettingsAPI();
      if (api) await api.removeIngredient(householdId, removing.id);
      else { const { error } = await supabase.from("ingredient_metadata").delete().eq("id", removing.id); if (error) throw error; }
      setItems(prev => prev.filter(i => i.id !== removing.id)); setRemoving(null);
    } catch (err) { setNotice(errorMessage(err)); }
    finally { operation.end(); }
  };

  const filtered = items.filter((i) => {
    const q = normalizeIngredient(filter);
    if (!q) return true;
    return (
      i.normalized_name.includes(q) ||
      i.display_name.toLowerCase().includes(q) ||
      getIngredientCategory(i.category, aisles).label.toLowerCase().includes(q)
    );
  });

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.hint}>
          Household ingredient catalog — used for autocomplete on the shopping
          list and when creating recipes. Separate from your recipe list.
        </Text>
        {!!notice && <Text accessibilityRole="alert" style={{ color: "#9a3412", marginBottom: 12 }}>{notice}</Text>}

        <View style={styles.addRow}>
          <TextInput
            style={styles.addInput}
            placeholder="Add ingredient…"
            value={newName}
            onChangeText={setNewName}
            onSubmitEditing={addIngredient}
            returnKeyType="done"
            autoCorrect={false}
            editable={!operation.busy}
          />
          <Pressable
            style={[styles.addButton, (!newName.trim() || adding) && styles.disabled]}
            onPress={addIngredient}
            disabled={!newName.trim() || operation.busy}
          >
            {adding ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={styles.addButtonText}>Add</Text>
            )}
          </Pressable>
        </View>

        <Pressable
          style={[styles.seedButton, seeding && styles.disabled]}
          onPress={seedFromRecipes}
          disabled={operation.busy}
        >
          <Text style={styles.seedButtonText}>
            {seeding ? "Seeding…" : "Seed from recipes"}
          </Text>
        </Pressable>

        <TextInput
          style={styles.filterInput}
          placeholder="Filter…"
          value={filter}
          onChangeText={setFilter}
          autoCorrect={false}
          clearButtonMode="while-editing"
        />

        <Text style={styles.count}>
          {filtered.length === items.length
            ? `${items.length} ingredient${items.length === 1 ? "" : "s"}`
            : `${filtered.length} of ${items.length}`}
        </Text>

        {filtered.length === 0 ? (
          <Text style={styles.empty}>
            {items.length === 0
              ? "No ingredients yet. Add some, or seed from your recipes."
              : "No matches."}
          </Text>
        ) : (
          filtered.map((item) => (
            <View key={item.id} style={styles.row}>
              <Pressable disabled={operation.busy} style={styles.rowMain} onPress={() => openEdit(item)}>
                <Text style={styles.rowName}>{item.display_name}</Text>
                <Text style={styles.rowMeta}>
                  {getIngredientCategory(item.category, aisles).label} · Tap to edit
                </Text>
              </Pressable>
              <Pressable
                style={styles.deleteBtn}
                onPress={() => { setNotice(""); setRemoving(item); }}
                disabled={operation.busy}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${item.display_name} from catalog`}
              >
                <Text style={styles.deleteText}>✕</Text>
              </Pressable>
            </View>
          ))
        )}
      </ScrollView>

      <Modal
        visible={editing !== null}
        transparent
        animationType="fade"
        onRequestClose={() => { if (!operation.busy) setEditing(null); }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Edit ingredient</Text>
            {!!notice && <Text accessibilityRole="alert">{notice}</Text>}
            <TextInput
              style={styles.modalInput}
              value={editName}
              onChangeText={setEditName}
              autoFocus
              autoCorrect={false}
              placeholder="Display name"
              editable={!operation.busy}
            />
            <Text style={styles.categoryLabel}>Aisle category</Text>
            <ScrollView
              style={styles.categoryList}
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
            >
              {aisles.map((cat) => {
                const selected = editCategory === cat.id;
                return (
                  <Pressable
                    key={cat.id}
                    style={[styles.categoryOption, selected && styles.categoryOptionSelected]}
                    onPress={() => setEditCategory(cat.id)}
                    disabled={operation.busy}
                  >
                    <Text
                      style={[
                        styles.categoryOptionText,
                        selected && styles.categoryOptionTextSelected,
                      ]}
                    >
                      {cat.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={styles.modalActions}>
              <Pressable
                style={[styles.modalSave, savingEdit && styles.disabled]}
                onPress={saveEdit}
                disabled={savingEdit || !editName.trim()}
              >
                {savingEdit ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.modalSaveText}>Save</Text>
                )}
              </Pressable>
              <Pressable disabled={operation.busy} onPress={() => setEditing(null)}>
                <Text style={styles.modalCancel}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      <ConfirmAction visible={removing !== null} title="Remove from catalog?" message={`Recipes using ${removing?.display_name ?? "this ingredient"} are unchanged. ${notice}`} confirmLabel="Remove" busy={operation.busy} onConfirm={() => void deleteIngredient()} onCancel={() => setRemoving(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  container: { flex: 1, backgroundColor: "#fff" },
  content: { padding: 20, paddingBottom: 48 },
  hint: { fontSize: 13, color: colors.muted, lineHeight: 18, marginBottom: 16 },
  addRow: { flexDirection: "row", gap: 8, marginBottom: 12 },
  addInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  addButton: {
    backgroundColor: colors.green,
    borderRadius: 8,
    paddingHorizontal: 16,
    justifyContent: "center",
    minWidth: 64,
    alignItems: "center",
  },
  addButtonText: { color: "#fff", fontWeight: "600", fontSize: 16 },
  seedButton: {
    borderWidth: 1,
    borderColor: colors.green,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center",
    marginBottom: 16,
  },
  seedButtonText: { color: colors.green, fontWeight: "600", fontSize: 14 },
  filterInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    marginBottom: 8,
    backgroundColor: "#fafafa",
  },
  count: { fontSize: 12, color: colors.muted, marginBottom: 8, fontWeight: "600" },
  empty: { color: colors.muted, textAlign: "center", marginTop: 24 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#f2f2f2",
    paddingVertical: 12,
  },
  rowMain: { flex: 1 },
  rowName: { fontSize: 16, fontWeight: "600", color: colors.ink },
  rowMeta: { fontSize: 12, color: colors.muted, marginTop: 2 },
  deleteBtn: { paddingHorizontal: 12, paddingVertical: 4 },
  deleteText: { color: colors.danger, fontSize: 16, fontWeight: "600" },
  disabled: { opacity: 0.6 },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    padding: 24,
  },
  modalCard: {
    ...layout.dialog,
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 20,
    maxHeight: "85%",
  },
  modalTitle: { fontSize: 18, fontWeight: "700", marginBottom: 12 },
  modalInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    marginBottom: 12,
  },
  categoryLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.muted,
    marginBottom: 8,
  },
  categoryList: {
    maxHeight: 240,
    marginBottom: 16,
  },
  categoryOption: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 4,
  },
  categoryOptionSelected: {
    backgroundColor: "#e8f4fc",
  },
  categoryOptionText: { fontSize: 15, color: colors.ink },
  categoryOptionTextSelected: { color: colors.green, fontWeight: "600" },
  modalActions: { gap: 12 },
  modalSave: {
    backgroundColor: colors.green,
    borderRadius: 8,
    padding: 14,
    alignItems: "center",
  },
  modalSaveText: { color: "#fff", fontWeight: "600", fontSize: 16 },
  modalCancel: { textAlign: "center", color: colors.muted, paddingVertical: 8 },
});
