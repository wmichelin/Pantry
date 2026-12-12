import { colors } from "../../components/theme";
import { Redirect, Stack } from "expo-router";
import { useAuth } from "../../lib/auth-context";
import { ActivityIndicator, View } from "react-native";

export default function AppLayout() {
  const { session, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (!session) {
    return <Redirect href="/(auth)/login" />;
  }

  return (
    <Stack screenOptions={{
      headerTintColor: colors.pine,
      headerStyle: { backgroundColor: colors.paper },
      headerShadowVisible: false,
      headerBackButtonDisplayMode: "minimal",
      contentStyle: { backgroundColor: colors.paper },
    }}>
      <Stack.Screen name="index" options={{ title: "Pantry" }} />
      <Stack.Screen name="create-household" options={{ title: "New Household" }} />
      <Stack.Screen name="join-household" options={{ title: "Join Household" }} />
      <Stack.Screen name="household" options={{ title: "Household", headerShown: false }} />
      <Stack.Screen name="household-edit" options={{ title: "Edit Household" }} />
      <Stack.Screen name="edit-aisles" options={{ title: "Edit Aisles" }} />
      <Stack.Screen name="create-recipe" options={{ title: "New Recipe" }} />
      <Stack.Screen name="recipe/[id]" options={{ title: "Recipe" }} />
      <Stack.Screen name="import-recipe" options={{ title: "Import Recipe" }} />
      <Stack.Screen name="review-recipe" options={{ title: "Review Recipe" }} />
      <Stack.Screen name="review-board" options={{ title: "Review Board" }} />
      <Stack.Screen name="week-queue" options={{ title: "This Week" }} />
      <Stack.Screen name="shopping-list" options={{ title: "Shopping List" }} />
      <Stack.Screen name="ingredients" options={{ title: "Ingredients" }} />
    </Stack>
  );
}
