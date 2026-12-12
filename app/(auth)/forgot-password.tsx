import { useState } from "react";
import * as Linking from "expo-linking";
import { supabase } from "../../lib/supabase";
import { AuthField, AuthForm } from "../../components/AuthForm";

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);

  const send = async () => {
    if (!email.trim()) throw new Error("Enter your email address.");
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: Linking.createURL("reset-password"),
    });
    if (error) throw error;
    setSent(true);
  };

  if (sent) return <AuthForm title="Check your email" description={`If ${email.trim()} has an account, a reset link is on its way.`} />;

  return (
    <AuthForm title="Reset password" description="Enter your email to get a password reset link."
      submitLabel="Send Reset Link" onSubmit={send}>
      <AuthField label="Email" placeholder="you@example.com" value={email} onChangeText={setEmail}
        keyboardType="email-address" textContentType="emailAddress" autoFocus />
    </AuthForm>
  );
}
