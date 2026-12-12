import { WebMessage } from "../components/WebMessage";
import { Slot, useRouter } from "expo-router";
import { useEffect } from "react";
import { Platform } from "react-native";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { AuthProvider } from "../lib/auth-context";
import { supabase } from "../lib/supabase";

function DeepLinkHandler() {
  const router = useRouter();

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") router.replace("/(auth)/reset-password");
    });
    return () => subscription.unsubscribe();
  }, [router]);

  return null;
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="dark" />
      <AuthProvider>
        <DeepLinkHandler />
        <Slot />
        <WebMessage />
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
