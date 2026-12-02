import { authErrorMessage } from "@core/auth-errors";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { Button, Card } from "@/components/ui";
import { authClient } from "@/lib/auth-client";
import { API_URL } from "@/lib/config";
import { useColors } from "@/lib/theme";
import { useAndroidTop } from "@/lib/insets";

export default function Konto() {
  const colors = useColors();
  const top = useAndroidTop();
  const { data: session } = authClient.useSession();
  const [deleting, setDeleting] = useState(false);
  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.body, top]}>
      <Text style={[styles.title, { color: colors.fg }]}>Konto</Text>
      <Card>
        <Text style={[styles.label, { color: colors.muted }]}>Angemeldet als</Text>
        <Text style={[styles.value, { color: colors.fg }]}>{session?.user.email}</Text>
      </Card>
      <Text style={[styles.note, { color: colors.muted }]}>
        Bankexporte importieren, den Finanzplan ändern und die übrigen Cockpit-Kacheln gibt es vorerst auf der Website.
      </Text>
      <View style={styles.actions}>
        <Button title="fnnzhrn.ch öffnen" variant="secondary" onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/depot`)} />
        <Button title="Abmelden" variant="secondary" onPress={() => authClient.signOut()} />
      </View>
      {deleting ? (
        <DeleteAccount onCancel={() => setDeleting(false)} />
      ) : (
        <Text accessibilityRole="button" style={[styles.link, { color: colors.down }]} onPress={() => setDeleting(true)}>
          Konto löschen …
        </Text>
      )}
    </ScrollView>
  );
}

/** Deletes the account for good after the password and a last confirmation; all its data goes with it. */
function DeleteAccount({ onCancel }: { onCancel: () => void }) {
  const colors = useColors();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    const { error } = await authClient.deleteUser({ password });
    if (error) {
      setBusy(false);
      return setError(authErrorMessage(error));
    }
    // The server already ended the session; this clears the copy in the keychain so the login shows.
    await authClient.signOut().catch(() => {});
  }

  function confirm() {
    if (!password) return setError("Gib dein Passwort ein.");
    Alert.alert("Konto wirklich löschen?", "Dein Konto und alle Daten darin werden sofort gelöscht.", [
      { text: "Abbrechen", style: "cancel" },
      { text: "Löschen", style: "destructive", onPress: () => void remove() },
    ]);
  }

  return (
    <Card style={styles.delete}>
      <Text style={[styles.deleteTitle, { color: colors.down }]}>Konto endgültig löschen</Text>
      <Text style={[styles.note, { color: colors.muted }]}>
        Dein Depot, dein Finanzplan, die Bankverbindung und die Assistent-Einstellungen werden gelöscht, auch auf der
        Website. Das lässt sich nicht rückgängig machen.
      </Text>
      <TextInput
        style={[styles.input, { color: colors.fg, backgroundColor: colors.bg, borderColor: colors.line }]}
        placeholder="Passwort"
        placeholderTextColor={colors.muted}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        onChangeText={setPassword}
        onSubmitEditing={confirm}
        returnKeyType="done"
        autoFocus
      />
      {error && <Text style={[styles.error, { color: colors.down }]}>{error}</Text>}
      <Button title="Endgültig löschen" variant="danger" busy={busy} onPress={confirm} />
      <Button title="Abbrechen" variant="secondary" onPress={onCancel} />
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { padding: 20, gap: 16 },
  title: { fontSize: 34, fontWeight: "700", letterSpacing: -0.5 },
  label: { fontSize: 13 },
  value: { fontSize: 17, fontWeight: "500", marginTop: 2 },
  note: { fontSize: 15, lineHeight: 21 },
  actions: { gap: 10 },
  link: { fontSize: 15, textAlign: "center", paddingVertical: 8 },
  delete: { gap: 10 },
  deleteTitle: { fontSize: 17, fontWeight: "600" },
  input: { height: 50, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, fontSize: 17 },
  error: { fontSize: 14 },
});
