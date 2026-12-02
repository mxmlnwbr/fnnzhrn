import { useState } from "react";
import { ScrollView, StyleSheet, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { DeleteAccount } from "@/components/DeleteAccount";
import { Button } from "@/components/ui";
import { authClient } from "@/lib/auth-client";
import { useColors } from "@/lib/theme";

/** A signed-in account that the owner hasn't approved yet; it can check again, sign out or delete itself. */
export default function Wartet() {
  const colors = useColors();
  const { data: session, refetch } = authClient.useSession();
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function check() {
    setChecking(true);
    setNote(null);
    // Ask the server, not the cached session, so a fresh approval shows at once.
    const { data } = await authClient.getSession({ query: { disableCookieCache: true } });
    await refetch();
    setChecking(false);
    if (!(data?.user as { authorized?: boolean } | undefined)?.authorized) setNote("Noch nicht freigeschaltet.");
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={[styles.title, { color: colors.fg }]}>Noch nicht freigeschaltet</Text>
        <Text style={[styles.lead, { color: colors.muted }]}>
          Dein Konto {session?.user.email} ist erstellt. Wir prüfen neue Konten von Hand und schicken dir eine E-Mail,
          sobald es freigeschaltet ist.
        </Text>
        {note && <Text style={[styles.lead, { color: colors.muted }]}>{note}</Text>}
        <Button title="Erneut prüfen" busy={checking} onPress={() => void check()} />
        <Button title="Abmelden" variant="secondary" onPress={() => authClient.signOut()} />
        {deleting ? (
          <DeleteAccount onCancel={() => setDeleting(false)} />
        ) : (
          <Text accessibilityRole="button" style={[styles.link, { color: colors.down }]} onPress={() => setDeleting(true)}>
            Konto löschen …
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { flexGrow: 1, justifyContent: "center", paddingHorizontal: 24, gap: 12 },
  link: { fontSize: 15, textAlign: "center", paddingVertical: 8 },
  title: { fontSize: 28, fontWeight: "700", letterSpacing: -0.5 },
  lead: { fontSize: 16, lineHeight: 22 },
});
