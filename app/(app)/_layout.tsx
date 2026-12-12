import { colors, serif } from "../../components/theme";
import { Redirect, Stack, usePathname, useRouter } from "expo-router";
import { useAuth } from "../../lib/auth-context";
import { ActivityIndicator, Platform, Pressable, Text, View } from "react-native";

export default function AppLayout() {
  const { session, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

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

  const stack = (
    <Stack screenOptions={{
      headerTintColor: colors.pine,
      headerStyle: { backgroundColor: colors.paper },
      headerShadowVisible: false,
      ...(Platform.OS === "web" && {
        headerTitleAlign: "center",
        headerTitleStyle: { fontFamily: serif, fontSize: 21, fontWeight: "bold" },
        headerLeft: () => (
          <Pressable accessibilityRole="button" accessibilityLabel="Back"
            style={{ padding: 12 }}
            onPress={() => router.canGoBack() ? router.back() : router.replace("/(app)")}>
            <Text style={{ color: colors.green, fontSize: 16, fontWeight: "600" }}>‹ Back</Text>
          </Pressable>
        ),
      }),
      headerBackButtonDisplayMode: "minimal",
      contentStyle: { backgroundColor: colors.paper },
    }}>
      <Stack.Screen name="index" options={{ title: "Pantry", headerShown: Platform.OS !== "web" }} />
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

  if (Platform.OS !== "web") return stack;

  // Keep the header controls aligned with the page, including on a direct visit.
  const shortForm = pathname === "/create-household" || pathname === "/join-household" || pathname === "/import-recipe";
  const maxWidth = pathname === "/household" ? 1120 : shortForm ? 560 : 760;
  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <View style={{ flex: 1, width: "100%", maxWidth, alignSelf: "center" }}>
        {stack}
      </View>
    </View>
  );
}
