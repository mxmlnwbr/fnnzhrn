import { authErrorMessage } from "@core/auth-errors";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button } from "@/components/ui";
import { authClient } from "@/lib/auth-client";
import { API_URL } from "@/lib/config";
import { useColors } from "@/lib/theme";

/**
 * Sign-in with the same account as fnnzhrn.ch, and creating one. A new account confirms its address by email
 * and then waits until the owner approves it (see `Pending`). Resetting the password happens on the website.
 */
export default function Login() {
  const colors = useColors();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  async function submit() {
    const trimmed = email.trim();
    if (!trimmed || !password) return setError("Gib deine E-Mail und dein Passwort ein.");
    if (mode === "signup" && password.length < 8) return setError("Das Passwort braucht mindestens 8 Zeichen.");
    setBusy(true);
    setError(null);
    if (mode === "signup") {
      const { error } = await authClient.signUp.email({ name: "", email: trimmed, password, callbackURL: "/login" });
      setBusy(false);
      if (error) return setError(authErrorMessage(error));
      return setSent(trimmed);
    }
    const { error } = await authClient.signIn.email({ email: trimmed, password });
    setBusy(false);
    if (error?.code === "EMAIL_NOT_VERIFIED")
      return setError("Bestätige zuerst deine E-Mail-Adresse. Wir haben dir einen Link geschickt.");
    if (error) setError(authErrorMessage(error));
    // On success the session changes and the root layout shows the tools.
  }

  function switchTo(to: "signin" | "signup") {
    setMode(to);
    setPassword("");
    setError(null);
  }

  if (sent) {
    return (
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.bg }]}>
        <View style={styles.body}>
          <Text style={[styles.brand, { color: colors.fg }]}>Schau in dein Postfach</Text>
          <Text style={[styles.lead, { color: colors.muted }]}>
            Wir haben einen Link an {sent} geschickt. Öffne ihn, um deine E-Mail zu bestätigen. Danach schalten wir dein
            Konto frei und schicken dir eine E-Mail; dann kannst du dich hier anmelden.
          </Text>
          <Button
            title="Zur Anmeldung"
            variant="secondary"
            onPress={() => {
              setSent(null);
              switchTo("signin");
            }}
          />
        </View>
      </SafeAreaView>
    );
  }

  const signup = mode === "signup";
  // The fields are uncontrolled (no `value`): iOS Password AutoFill writes into them natively, and a
  // controlled field could be reset by a render before React has seen that text.
  const input = [styles.input, { color: colors.fg, backgroundColor: colors.card, borderColor: colors.line }];
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.body}>
        <View style={styles.header}>
          <Text style={[styles.brand, { color: colors.fg }]}>fnnzhrn</Text>
          <Text style={[styles.lead, { color: colors.muted }]}>
            {signup ? "Erstell dein fnnzhrn-Konto." : "Melde dich mit deinem fnnzhrn-Konto an."}
          </Text>
        </View>
        <TextInput
          key={`email-${mode}`}
          style={input}
          placeholder="E-Mail"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoComplete={signup ? "email" : "username"}
          keyboardType="email-address"
          textContentType={signup ? "emailAddress" : "username"}
          defaultValue={email}
          onChangeText={setEmail}
        />
        <TextInput
          key={`password-${mode}`}
          style={input}
          placeholder={signup ? "Passwort (mindestens 8 Zeichen)" : "Passwort"}
          placeholderTextColor={colors.muted}
          secureTextEntry
          autoComplete={signup ? "new-password" : "current-password"}
          textContentType={signup ? "newPassword" : "password"}
          onChangeText={setPassword}
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        {error && <Text style={[styles.error, { color: colors.down }]}>{error}</Text>}
        <Button title={signup ? "Konto erstellen" : "Anmelden"} onPress={submit} busy={busy} />

        <Pressable onPress={() => switchTo(signup ? "signin" : "signup")} style={styles.link}>
          <Text style={[styles.linkText, { color: colors.accent }]}>
            {signup ? "Schon ein Konto? Anmelden" : "Noch kein Konto? Konto erstellen"}
          </Text>
        </Pressable>
        {!signup && (
          <Pressable onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/login`)} style={styles.linkSmall}>
            <Text style={[styles.linkText, { color: colors.muted }]}>Passwort vergessen? Auf fnnzhrn.ch</Text>
          </Pressable>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { flex: 1, justifyContent: "center", paddingHorizontal: 24, gap: 12 },
  header: { marginBottom: 24, gap: 6 },
  brand: { fontSize: 40, fontWeight: "700", letterSpacing: -1 },
  lead: { fontSize: 16 },
  input: { height: 50, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, fontSize: 17 },
  error: { fontSize: 15 },
  link: { paddingVertical: 12, alignItems: "center" },
  linkSmall: { paddingVertical: 4, alignItems: "center" },
  linkText: { fontSize: 15, textAlign: "center" },
});
