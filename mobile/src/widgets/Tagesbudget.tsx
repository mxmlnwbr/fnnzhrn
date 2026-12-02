import { Text, VStack } from "@expo/ui/swift-ui";
import { containerBackground, font, foregroundStyle, lineLimit, minimumScaleFactor, monospacedDigit, padding } from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";

export interface TagesbudgetProps {
  /** Formatted, e.g. "CHF 43.77"; "–" until the app has sent a value. */
  amount: string;
  /** Under the amount, e.g. "Tag 7 von 30". */
  caption: string;
  negative: boolean;
}

/**
 * The Tagesbudget on the home screen: what can still be spent today. The app sends the values
 * (src/lib/tagesbudget-widget.ts), and only for the owner; everyone else sees the placeholder.
 */
const Tagesbudget = (props: TagesbudgetProps, environment: WidgetEnvironment) => {
  "widget";
  const small = environment.widgetFamily === "systemSmall";
  return (
    <VStack alignment="leading" spacing={2} modifiers={[containerBackground({ type: "hierarchical", style: "quinary" }, "widget"), padding({ all: small ? 2 : 6 })]}>
      <Text modifiers={[font({ size: 13, weight: "semibold" }), foregroundStyle({ type: "hierarchical", style: "secondary" })]}>Heute verfügbar</Text>
      <Text
        modifiers={[
          font({ size: small ? 30 : 40, weight: "heavy" }),
          monospacedDigit(),
          // One line, shrunk to fit, so a long amount doesn't break in the middle.
          lineLimit(1),
          minimumScaleFactor(0.4),
          foregroundStyle(props.negative ? "#dc2626" : { type: "hierarchical", style: "primary" }),
        ]}>
        {props.amount}
      </Text>
      <Text modifiers={[font({ size: 12 }), foregroundStyle({ type: "hierarchical", style: "secondary" })]}>{props.caption}</Text>
    </VStack>
  );
};

export default createWidget<TagesbudgetProps>("Tagesbudget", Tagesbudget, { amount: "–", caption: "Öffne fnnzhrn", negative: false });
