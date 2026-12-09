import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { DeleteAccount } from "@/components/DeleteAccount";
import { Button, Card } from "@/components/ui";
import { ApplePayShortcut } from "@/components/ApplePayShortcut";
import { authClient } from "@/lib/auth-client";
import { disableBackground } from "@/lib/background";
import { API_URL } from "@/lib/config";
import { useColors } from "@/lib/theme";
import { useAndroidTop } from "@/lib/insets";

export default function Konto() {
  const colors = useColors();
  const top = useAndroidTop();
  const { data: session } = authClient.useSession();
  const [deleting, setDeleting] = useState(false);
  const owner = (session?.user as { owner?: boolean } | undefined)?.owner === true;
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
      {owner && <ApplePayShortcut />}
      <Text style={[styles.note, { color: colors.muted }]}>
        Bankexporte importieren, den Finanzplan ändern und die übrigen Cockpit-Kacheln gibt es vorerst auf der Website.
      </Text>
      <View style={styles.actions}>
        <Button title="fnnzhrn.ch öffnen" variant="secondary" onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/depot`)} />
        <Button
          title="Abmelden"
          variant="secondary"
          onPress={async () => {
            // Before signing out: telling the server to stop waking this phone needs the session.
            await disableBackground(true);
            authClient.signOut();
          }}
        />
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

const styles = StyleSheet.create({
  body: { padding: 20, gap: 16 },
  title: { fontSize: 34, fontWeight: "700", letterSpacing: -0.5 },
  label: { fontSize: 13 },
  value: { fontSize: 17, fontWeight: "500", marginTop: 2 },
  note: { fontSize: 15, lineHeight: 21 },
  actions: { gap: 10 },
  link: { fontSize: 15, textAlign: "center", paddingVertical: 8 },
});
