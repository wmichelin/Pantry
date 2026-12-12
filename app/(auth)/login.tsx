import { useState } from "react";
import { useAuth } from "../../lib/auth-context";
import { AuthField, AuthForm } from "../../components/AuthForm";

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const login = async () => {
    if (!email.trim() || !password) throw new Error("Enter your email and password.");
    const { error } = await signIn(email.trim(), password);
    if (error) throw new Error(error);
  };

  return (
    <AuthForm login title="Welcome back" description="Sign in to plan meals and shop together."
      submitLabel="Sign In" onSubmit={login}>
      <AuthField label="Email" placeholder="you@example.com" value={email} onChangeText={setEmail}
        keyboardType="email-address" textContentType="username" autoComplete="username" />
      <AuthField label="Password" value={password} onChangeText={setPassword} secureTextEntry
        textContentType="password" autoComplete="current-password" returnKeyType="go" />
    </AuthForm>
  );
}
