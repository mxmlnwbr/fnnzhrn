import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import type { Palette } from "@/lib/theme";

const percent = (v: number) => `${(v * 100).toFixed(1)}%`;

/**
 * A donut of `slices`, like the website's (recharts there). The selected slice stands out and its share is
 * shown in the middle, else `center`. `label` is what the middle says for a slice; its key by default.
 */
export function Donut({
  slices,
  selected,
  center,
  colors,
  size = 150,
  label = (key) => key,
}: {
  slices: { key: string; value: number; color: string }[];
  selected: number | null;
  center: { label: string; value: string };
  colors: Palette;
  size?: number;
  label?: (key: string) => string;
}) {
  const stroke = Math.round(size * 0.16);
  const r = (size - stroke - 4) / 2;
  const circumference = 2 * Math.PI * r;
  const total = slices.reduce((s, x) => s + Math.max(0, x.value), 0);
  const gap = slices.filter((s) => s.value > 0).length > 1 ? 2 : 0;
  let offset = 0;
  const current = selected !== null ? slices[selected] : null;
  return (
    <View style={{ width: size, height: size, alignSelf: "center" }}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: "-90deg" }] }}>
        {total > 0 &&
          slices.map((s, i) => {
            const length = (Math.max(0, s.value) / total) * circumference;
            const dash = Math.max(0, length - gap);
            const el = (
              <Circle
                key={s.key}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={selected === i ? stroke + 4 : stroke}
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-offset}
                opacity={selected === null || selected === i ? 1 : 0.35}
              />
            );
            offset += length;
            return el;
          })}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center, { paddingHorizontal: stroke + 6 }]} pointerEvents="none">
        <Text style={[styles.label, { color: colors.muted }]} numberOfLines={1}>
          {current ? label(current.key) : center.label}
        </Text>
        <Text style={[styles.value, { color: colors.fg }]} numberOfLines={1} adjustsFontSizeToFit>
          {current ? (total > 0 ? percent(Math.max(0, current.value) / total) : "–") : center.value}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  label: { fontSize: 13 },
  value: { fontSize: 20, fontWeight: "700", fontVariant: ["tabular-nums"] },
});
