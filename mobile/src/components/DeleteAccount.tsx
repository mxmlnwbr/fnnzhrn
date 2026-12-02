import { authErrorMessage } from "@core/auth-errors";
import { useState } from "react";
import { Alert, StyleSheet, Text, TextInput } from "react-native";

import { Button, Card } from "@/components/ui";
import { authClient } from "@/lib/auth-client";
import { useColors } from "@/lib/theme";

/** Deletes the account for good after the password and a last confirmation; all its data goes with it. */
export function DeleteAccount({ onCancel }: { onCancel: () => void }) {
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
  note: { fontSize: 15, lineHeight: 21 },
  delete: { gap: 10 },
  deleteTitle: { fontSize: 17, fontWeight: "600" },
  input: { height: 50, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, fontSize: 17 },
  error: { fontSize: 14 },
});
