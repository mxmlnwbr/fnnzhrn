import { type Budget, type MonthExpense, parseAmount, planMonth } from "@core/budget";
import { isBankExpense } from "@core/bank/import";
import { isTapExpense } from "@core/bank/tap";
import { DEFAULT_CYCLE_DAY, dailyBudget, MAX_CYCLE_DAY } from "@core/daily";
import { useRef, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, type TextInputInstance, View } from "react-native";

import { Button, Card } from "@/components/ui";
import { useDiscreet } from "@/lib/discreet";
import { formatMoney } from "@/lib/format";
import type { Palette } from "@/lib/theme";

type Kind = "income" | "expense";

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const shortDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString("de-CH", { day: "numeric", month: "short" });
const dayLabel = (date: string, today: string) =>
  date === today ? "heute" : new Date(`${date}T12:00:00`).toLocaleDateString("de-CH", { weekday: "short", day: "numeric", month: "short" });

export interface BankLine {
  /** "Revolut · abgeglichen 23:10", or what went wrong. */
  text: string;
  error?: boolean;
  busy?: boolean;
}

/**
 * The Tagesbudget, only for the owner, as on the website (src/components/DailyBudget.tsx) and with the same
 * calculation (src/lib/daily.ts): what the plan leaves free, given out day by day over the cycle; what's spent
 * comes off, + enters income and − an expense, both dated today. ‹ shows earlier cycles.
 */
export function Heute({
  budget,
  colors,
  bank,
  onChange,
  onSync,
}: {
  budget: Budget;
  colors: Palette;
  bank: BankLine | null;
  onChange: (update: (b: Budget) => Budget) => void;
  onSync: () => void;
}) {
  const [offset, setOffset] = useState(0);
  const [kind, setKind] = useState<Kind | null>(null);
  const [amount, setAmount] = useState("");
  const [name, setName] = useState("");
  const nameRef = useRef<TextInputInstance>(null);
  const discreet = useDiscreet();
  const d = dailyBudget(budget, new Date(), offset);
  const money = (v: number) => (discreet ? "•••" : formatMoney(v, budget.currency));
  const oldest = budget.months[0]?.month ?? d.today.slice(0, 7);
  const value = Math.abs(parseAmount(amount));
  const negative = d.available < 0;

  function add() {
    if (!kind || !value) return;
    const key = d.today.slice(0, 7);
    const entry: MonthExpense = {
      id: newId(),
      name: name.trim() || (kind === "income" ? "Einnahme" : "Ausgabe"),
      amount: kind === "income" ? -value : value,
      date: d.today,
    };
    onChange((b) => {
      const month = b.months.find((m) => m.month === key) ?? planMonth(b, key);
      return { ...b, months: [...b.months.filter((m) => m.month !== key), { ...month, expenses: [...month.expenses, entry] }] };
    });
    setKind(null);
    setAmount("");
    setName("");
  }

  const remove = (e: MonthExpense) =>
    Alert.alert(`${e.name || "Eintrag"} löschen?`, isBankExpense(e) ? "Kommt beim nächsten Abgleich nicht wieder." : undefined, [
      { text: "Abbrechen", style: "cancel" },
      {
        text: "Löschen",
        style: "destructive",
        onPress: () =>
          onChange((b) => ({
            ...b,
            months: b.months.map((m) => (m.expenses.some((x) => x.id === e.id) ? { ...m, expenses: m.expenses.filter((x) => x.id !== e.id) } : m)),
            ...(isBankExpense(e) ? { bankSkipped: [...(b.bankSkipped ?? []), e.id] } : {}),
          })),
      },
    ]);

  const input = [styles.input, { color: colors.fg, backgroundColor: colors.bg, borderColor: colors.line }];
  const cycleDay = budget.cycleDay ?? DEFAULT_CYCLE_DAY;

  return (
    <>
      <View style={styles.nav}>
        <Nav label="‹" hint="Zyklus davor" disabled={d.cycle.start.slice(0, 7) <= oldest} onPress={() => setOffset(offset - 1)} colors={colors} />
        <View style={styles.navTitle}>
          <Text style={[styles.navText, { color: colors.fg }]}>
            {shortDate(d.cycle.start)} – {shortDate(d.cycle.end)}
          </Text>
          {!d.past && <Text style={[styles.small, { color: colors.muted }]}>laufend</Text>}
        </View>
        <Nav label="›" hint="Zyklus danach" disabled={offset >= 0} onPress={() => setOffset(offset + 1)} colors={colors} />
      </View>

      <Card style={styles.hero}>
        <Text style={[styles.label, { color: colors.muted }]}>{d.past ? (negative ? "Überzogen am Ende" : "Übrig am Ende") : "Heute verfügbar"}</Text>
        <Text style={[styles.huge, { color: negative ? colors.down : colors.fg }]} adjustsFontSizeToFit numberOfLines={1} accessibilityLiveRegion="polite">
          {money(d.past ? Math.abs(d.available) : d.available)}
        </Text>
        <Text style={[styles.small, { color: colors.muted }]}>
          {money(d.perDay)} pro Tag · {d.past ? `${d.cycle.days} Tage` : `Tag ${d.day} von ${d.cycle.days}`}
        </Text>

        {!d.past && (
          <>
            <View style={styles.buttons}>
              <Round label="+" hint="Einnahme eintragen" active={kind === "income"} color={colors.up} onPress={() => setKind(kind === "income" ? null : "income")} />
              <Round label="−" hint="Ausgabe eintragen" active={kind === "expense"} color={colors.down} onPress={() => setKind(kind === "expense" ? null : "expense")} />
            </View>
            {kind && (
              <View style={styles.form}>
                <TextInput
                  style={[input, styles.amountInput]}
                  placeholder="0.00"
                  placeholderTextColor={colors.muted}
                  keyboardType="decimal-pad"
                  autoFocus
                  value={amount}
                  onChangeText={setAmount}
                  accessibilityLabel={kind === "income" ? "Betrag der Einnahme" : "Betrag der Ausgabe"}
                />
                <TextInput
                  ref={nameRef}
                  style={input}
                  placeholder={kind === "income" ? "Wofür (optional), z. B. Twint" : "Wofür (optional), z. B. Kaffee"}
                  placeholderTextColor={colors.muted}
                  value={name}
                  onChangeText={setName}
                  maxLength={200}
                  returnKeyType="done"
                  onSubmitEditing={add}
                />
                <Button title={kind === "income" ? "+ Eintragen" : "− Eintragen"} onPress={add} />
              </View>
            )}
            {bank && (
              <Pressable onPress={onSync} disabled={bank.busy} accessibilityRole="button" hitSlop={8}>
                <Text style={[styles.bank, { color: bank.error ? colors.down : colors.muted }]}>{bank.busy ? "Revolut wird abgeglichen …" : `${bank.text} · ↻`}</Text>
              </Pressable>
            )}
          </>
        )}
      </Card>

      <Card>
        <Text style={[styles.cardTitle, { color: colors.fg }]}>{d.past ? "In diesem Zyklus" : "Diesen Zyklus"}</Text>
        <View style={styles.stats}>
          <Stat label="frei im Zyklus" value={money(d.free)} colors={colors} />
          <Stat label={d.past ? "verteilt" : "bis heute"} value={money(d.allowance)} colors={colors} />
          <Stat label="ausgegeben" value={money(d.spent)} colors={colors} />
        </View>
      </Card>

      {d.entries.length === 0 ? (
        <Text style={[styles.note, { color: colors.muted }]}>Nichts in diesem Zyklus.</Text>
      ) : (
        <Card style={styles.list}>
          {d.entries.map((e, i) => (
            <Pressable
              key={e.id}
              onLongPress={() => remove(e)}
              accessibilityHint="Lange drücken zum Löschen"
              style={[styles.row, i > 0 && { borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth }]}>
              <View style={styles.rowText}>
                <Text style={[styles.rowName, { color: colors.fg }]} numberOfLines={1}>
                  {e.name || "Eintrag"}
                </Text>
                <Text style={[styles.small, { color: colors.muted }]} numberOfLines={1}>
                  {e.date ? dayLabel(e.date, d.today) : "ohne Datum"}
                  {isTapExpense(e) ? " · Apple Pay" : isBankExpense(e) ? " · Revolut" : " · von Hand"}
                  {e.original ? ` · ${e.original}` : ""}
                  {e.pending ? " · ausstehend" : ""}
                </Text>
              </View>
              <Text style={[styles.amount, { color: e.amount < 0 ? colors.up : colors.fg }]}>
                {e.amount < 0 ? `+ ${money(-e.amount)}` : `− ${money(e.amount)}`}
              </Text>
            </Pressable>
          ))}
        </Card>
      )}

      <Text style={[styles.section, { color: colors.fg }]}>Zyklus beginnt jeweils am</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {Array.from({ length: MAX_CYCLE_DAY }, (_, i) => i + 1).map((n) => {
          const selected = n === cycleDay;
          return (
            <Pressable
              key={n}
              onPress={() => {
                onChange((b) => ({ ...b, cycleDay: n }));
                setOffset(0);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={[styles.chip, selected ? { backgroundColor: colors.accentSoft, borderColor: colors.accent } : { borderColor: colors.line }]}>
              <Text style={[styles.chipText, { color: selected ? colors.accent : colors.fg }]}>{n}.</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <Text style={[styles.footnote, { color: colors.muted }]}>Lange drücken, um einen Eintrag zu löschen.</Text>
    </>
  );
}

function Round({ label, hint, active, color, onPress }: { label: string; hint: string; active: boolean; color: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={hint}
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [styles.round, { backgroundColor: active ? color : `${color}26`, opacity: pressed ? 0.7 : 1 }]}>
      <Text style={[styles.roundText, { color: active ? "#fff" : color }]}>{label}</Text>
    </Pressable>
  );
}

function Nav({ label, hint, disabled, onPress, colors }: { label: string; hint: string; disabled: boolean; onPress: () => void; colors: Palette }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={hint}
      hitSlop={8}
      style={[styles.navButton, { borderColor: colors.line, opacity: disabled ? 0.35 : 1 }]}>
      <Text style={[styles.navText, { color: colors.fg }]}>{label}</Text>
    </Pressable>
  );
}

function Stat({ label, value, colors }: { label: string; value: string; colors: Palette }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.small, { color: colors.muted }]}>{label}</Text>
      <Text style={[styles.statValue, { color: colors.fg }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  navTitle: { alignItems: "center" },
  navButton: { width: 40, height: 36, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, alignItems: "center", justifyContent: "center" },
  navText: { fontSize: 17, fontWeight: "600", fontVariant: ["tabular-nums"] },
  hero: { alignItems: "center", paddingVertical: 24 },
  label: { fontSize: 15 },
  huge: { fontSize: 56, fontWeight: "800", letterSpacing: -1, fontVariant: ["tabular-nums"], marginVertical: 4 },
  small: { fontSize: 13, fontVariant: ["tabular-nums"] },
  buttons: { flexDirection: "row", justifyContent: "space-between", alignSelf: "stretch", paddingHorizontal: 32, marginTop: 24 },
  round: { width: 68, height: 68, borderRadius: 34, alignItems: "center", justifyContent: "center" },
  roundText: { fontSize: 38, fontWeight: "300", marginTop: -3 },
  form: { alignSelf: "stretch", gap: 8, marginTop: 16 },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, paddingHorizontal: 12, height: 44, fontSize: 17 },
  amountInput: { textAlign: "right", fontSize: 22, fontVariant: ["tabular-nums"], height: 52 },
  bank: { fontSize: 13, marginTop: 20, textAlign: "center" },
  cardTitle: { fontSize: 15, fontWeight: "600", marginBottom: 10 },
  stats: { flexDirection: "row", gap: 8 },
  stat: { flex: 1, alignItems: "center", gap: 2 },
  statValue: { fontSize: 15, fontWeight: "600", fontVariant: ["tabular-nums"] },
  list: { paddingVertical: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  rowText: { flex: 1, gap: 2 },
  rowName: { fontSize: 16 },
  amount: { fontSize: 16, fontVariant: ["tabular-nums"] },
  note: { fontSize: 15, textAlign: "center", marginVertical: 8 },
  section: { fontSize: 17, fontWeight: "600", marginTop: 8 },
  chips: { gap: 6, paddingVertical: 2 },
  chip: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { fontSize: 15, fontVariant: ["tabular-nums"] },
  footnote: { fontSize: 13, textAlign: "center" },
});
