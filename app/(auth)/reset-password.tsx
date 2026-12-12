import { showError } from "../../lib/db";
import { useState } from "react";
import { Platform } from "react-native";
import * as Linking from "expo-linking";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth-context";
import { AuthField, AuthForm } from "../../components/AuthForm";

export default function ResetPasswordScreen() {
  const { session } = useAuth();
  const link = Linking.useLinkingURL();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [updated, setUpdated] = useState(false);
  const [acceptedLink, setAcceptedLink] = useState<string | null>(null);

  const reset = async () => {
    if (password.length < 6) throw new Error("Use at least six characters.");
    if (password !== confirm) throw new Error("Passwords don’t match.");

    // Native links carry tokens in the fragment. Keep them out of route parameters.
    if (Platform.OS !== "web" && (!session || !link || acceptedLink !== link)) {
      const params = new URLSearchParams(link?.split("#")[1] ?? "");
      const access_token = params.get("access_token");
      const refresh_token = params.get("refresh_token");
      if (!link || params.get("type") !== "recovery" || !access_token || !refresh_token) {
        throw new Error("Open a new reset link from your email to continue.");
      }
      const { error } = await supabase.auth.setSession({ access_token, refresh_token });
      if (error) throw error;
      setAcceptedLink(link);
    }

    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
    setUpdated(true);
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) showError("Password updated, but couldn’t sign out", signOutError);
  };

  if (updated) return <AuthForm title="Password updated" description={session ? "You’re still signed in. Sign out from your household settings." : "You can now sign in with your new password."} />;
  return (
    <AuthForm title="New password" onSubmit={reset} submitLabel="Update Password">
      <AuthField label="New password" value={password} onChangeText={setPassword}
        secureTextEntry textContentType="newPassword" autoFocus />
      <AuthField label="Confirm new password" value={confirm} onChangeText={setConfirm}
        secureTextEntry textContentType="newPassword" />
    </AuthForm>
  );
}
