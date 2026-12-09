import { useEffect, useState } from "react";
import { Alert, Platform, Share, StyleSheet, Text, View } from "react-native";

import { Button, Card } from "@/components/ui";
import { deleteJson, getJson, postJson } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { useColors } from "@/lib/theme";

const date = (iso: string) => new Date(iso).toLocaleDateString("de-CH", { day: "numeric", month: "short", year: "numeric" });

/**
 * The key for the owner's Apple Pay shortcut: an automation in Apple's Shortcuts app that runs when the Revolut
 * card pays with Apple Pay and reports the payment to /api/bank/tap at once, so the Tagesbudget and its widget
 * count it before Revolut does. The key is shown once, when it's made.
 */
export function ApplePayShortcut() {
  const colors = useColors();
  const [created, setCreated] = useState<string | null | undefined>(undefined);
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getJson<{ exists: boolean; createdAt?: string }>("/api/bank/shortcut")
      .then((r) => setCreated(r.exists ? (r.createdAt ?? "") : null))
      .catch(() => setCreated(null));
  }, []);

  if (Platform.OS !== "ios" || created === undefined) return null;

  async function create() {
    setBusy(true);
    try {
      const r = await postJson<{ token: string }>("/api/bank/shortcut", {});
      setToken(r.token);
      setCreated(new Date().toISOString());
    } catch (e) {
      Alert.alert("Nicht erstellt", (e as Error).message);
    }
    setBusy(false);
  }

  const remove = () =>
    Alert.alert("Schlüssel löschen?", "Der Kurzbefehl meldet danach keine Zahlungen mehr.", [
      { text: "Abbrechen", style: "cancel" },
      {
        text: "Löschen",
        style: "destructive",
        onPress: async () => {
          await deleteJson("/api/bank/shortcut", {}).catch(() => {});
          setCreated(null);
          setToken(null);
        },
      },
    ]);

  const muted = [styles.text, { color: colors.muted }];
  return (
    <Card style={styles.card}>
      <Text style={[styles.title, { color: colors.fg }]}>Apple Pay sofort zählen</Text>
      <Text style={muted}>
        Ein Kurzbefehl meldet jede Zahlung mit der Revolut-Karte sofort. Das Tagesbudget und das Widget zählen sie gleich mit; sobald Revolut sie
        bringt, ersetzt sie der Eintrag der Bank.
      </Text>
      {token ? (
        <>
          <Text style={muted}>Dein Schlüssel, nur jetzt sichtbar:</Text>
          <Text selectable style={[styles.token, { color: colors.fg, borderColor: colors.line }]}>
            {token}
          </Text>
          <Button title="Schlüssel teilen / kopieren" onPress={() => Share.share({ message: token })} />
        </>
      ) : (
        created && <Text style={muted}>Schlüssel erstellt am {date(created)}.</Text>
      )}
      <Text style={[styles.steps, { color: colors.fg }]}>
        {`So richtest du ihn ein:
1. Kurzbefehle → Automation → + → Transaktion. Karte: Revolut, «Sofort ausführen».
2. Aktion «Inhalte von URL abrufen»:
   URL ${API_URL}/api/bank/tap
   Methode POST
   Header Authorization: Bearer <Schlüssel>
   Anfragetext JSON: amount = Betrag, merchant = Händler
3. Optional: «Mitteilung anzeigen» mit dem Feld text der Antwort, z. B. «Heute noch CHF 43.20».`}
      </Text>
      <View style={styles.actions}>
        <Button title={created ? "Neuen Schlüssel erstellen" : "Schlüssel erstellen"} variant={created ? "secondary" : "primary"} busy={busy} onPress={create} />
        {created && <Button title="Schlüssel löschen" variant="secondary" onPress={remove} />}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  title: { fontSize: 17, fontWeight: "600" },
  text: { fontSize: 15, lineHeight: 21 },
  token: { fontSize: 14, fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }), borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, padding: 10 },
  steps: { fontSize: 14, lineHeight: 20 },
  actions: { gap: 8 },
});
