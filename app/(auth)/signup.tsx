import { useState } from "react";
import { useAuth } from "../../lib/auth-context";
import { AuthField, AuthForm } from "../../components/AuthForm";

export default function SignupScreen() {
  const { signUp } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sent, setSent] = useState(false);

  const signup = async () => {
    if (!displayName.trim() || !email.trim() || !password) throw new Error("Complete every field to continue.");
    const { error } = await signUp(email.trim(), password, displayName.trim());
    if (error) throw new Error(error);
    setSent(true);
  };

  if (sent) return <AuthForm title="Check your email" description={`Follow the confirmation link sent to ${email.trim()}, then sign in here.`} />;

  return (
    <AuthForm title="Create your account" submitLabel="Sign Up" onSubmit={signup}>
      <AuthField label="Display name" value={displayName} onChangeText={setDisplayName}
        autoCapitalize="words" textContentType="name" />
      <AuthField label="Email" placeholder="you@example.com" value={email} onChangeText={setEmail}
        keyboardType="email-address" textContentType="emailAddress" />
      <AuthField label="Password" value={password} onChangeText={setPassword} secureTextEntry
        textContentType="newPassword" />
    </AuthForm>
  );
}
