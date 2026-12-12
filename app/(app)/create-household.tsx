import { form } from "../../components/theme";
import { showMessage } from "../../lib/db";
import { useState } from "react";
import {
  Text,
  TextInput,
  Pressable,
  ScrollView,
} from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../../lib/auth-context";
import { supabase } from "../../lib/supabase";
import { createHousehold, stagingAPIOrigin } from "../../lib/pantry-api";

function generateInviteCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export default function CreateHouseholdScreen() {
  const { user, session } = useAuth();
  const router = useRouter();
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);

  const handleCreate = async () => {
    if (!name.trim()) return;
    setLoading(true);

    const displayName =
      user?.user_metadata?.display_name ?? user?.email ?? "Owner";

    const apiURL = stagingAPIOrigin();
    if (apiURL && session?.access_token) {
      try {
        const household = await createHousehold(
          apiURL,
          session.access_token,
          name.trim(),
          displayName
        );
        setLoading(false);
        router.replace({
          pathname: "/(app)/household",
          params: { id: household.id },
        });
      } catch (error) {
        setLoading(false);
        showMessage("Error", error instanceof Error ? error.message : "Could not create household.");
      }
      return;
    }

    const inviteCode = generateInviteCode();

    const { data: household, error: hError } = await supabase
      .from("households")
      .insert({ name: name.trim(), invite_code: inviteCode, created_by: user!.id })
      .select()
      .single();

    if (hError) {
      setLoading(false);
      showMessage("Error", hError.message);
      return;
    }

    const { error: mError } = await supabase.from("household_members").insert({
      household_id: household.id,
      user_id: user!.id,
      display_name: displayName,
      role: "owner",
    });

    setLoading(false);

    if (mError) {
      showMessage("Error", mError.message);
      return;
    }

    router.replace({
      pathname: "/(app)/household",
      params: { id: household.id },
    });
  };

  return (
    <ScrollView contentContainerStyle={form.card} automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled">
      <Text style={form.label}>Household Name</Text>
      <TextInput
        accessibilityLabel="Household Name"
        returnKeyType="go"
        onSubmitEditing={() => { if (!loading) void handleCreate(); }}
        style={form.input}
        placeholder='e.g. "The Michelins"'
        value={name}
        onChangeText={setName}
        autoFocus
      />

      <Pressable
        accessibilityRole="button"
        style={[form.button, loading && form.buttonDisabled]}
        onPress={handleCreate}
        disabled={loading}
      >
        <Text style={form.buttonText}>
          {loading ? "Creating..." : "Create Household"}
        </Text>
      </Pressable>
    </ScrollView>
  );
}
