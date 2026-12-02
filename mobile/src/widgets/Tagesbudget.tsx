import { HStack, Rectangle, RoundedRectangle, Text, VStack } from "@expo/ui/swift-ui";
import { containerBackground, font, foregroundStyle, frame, lineLimit, minimumScaleFactor, monospacedDigit, padding } from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";

/** One day in the outlook: today and the two after it. */
export interface TagesbudgetDay {
  /** "Heute", "Do", "Fr". */
  label: string;
  /** Formatted, e.g. "CHF 29.47". */
  amount: string;
  negative: boolean;
  /** The bar above (left over) or below (overspent) the line, in points; the app scales them. */
  up: number;
  down: number;
}

export interface TagesbudgetProps {
  /** Formatted, e.g. "CHF 43.77"; "–" until the app has sent a value. */
  amount: string;
  /** Under the amount in the small widget, e.g. "Tag 7 von 30". */
  caption: string;
  negative: boolean;
  /** Today and the next two days if nothing more is spent; empty for the placeholder. */
  days: TagesbudgetDay[];
}

/**
 * The Tagesbudget on the home screen: what can still be spent today, and in the medium size how it goes on
 * over the next two days if nothing more is spent, each with a bar above the line (left over) or below it
 * (overspent). The app sends the values (src/lib/tagesbudget-widget.ts), and only for the owner; everyone
 * else sees the placeholder.
 */
const Tagesbudget = (props: TagesbudgetProps, environment: WidgetEnvironment) => {
  "widget";
  // Everything a widget uses has to be inside it.
  const red = "#e5484d";
  const green = "#30a46c";
  const bar = 26;
  const color = (negative: boolean) => (negative ? red : { type: "hierarchical" as const, style: "primary" as const });
  const background = containerBackground({ type: "hierarchical", style: "quinary" }, "widget");
  const secondary = foregroundStyle({ type: "hierarchical", style: "secondary" });

  if (environment.widgetFamily !== "systemMedium" || props.days.length === 0)
    return (
      <VStack alignment="leading" spacing={2} modifiers={[background, padding({ all: 2 })]}>
        <Text modifiers={[font({ size: 13, weight: "semibold" }), secondary]}>Heute verfügbar</Text>
        <Text modifiers={[font({ size: 30, weight: "heavy" }), monospacedDigit(), lineLimit(1), minimumScaleFactor(0.4), foregroundStyle(color(props.negative))]}>
          {props.amount}
        </Text>
        <Text modifiers={[font({ size: 12 }), secondary]}>{props.caption}</Text>
      </VStack>
    );

  return (
    <VStack spacing={6} modifiers={[background]}>
      <Text modifiers={[font({ size: 40, weight: "heavy" }), monospacedDigit(), lineLimit(1), minimumScaleFactor(0.5), foregroundStyle(color(props.negative))]}>
        {props.amount}
      </Text>
      <HStack spacing={0}>
        {props.days.map((day) => (
          <VStack key={day.label} spacing={0} modifiers={[frame({ maxWidth: 1000 })]}>
            <RoundedRectangle
              cornerRadius={3}
              modifiers={[frame({ width: 20, height: day.up }), foregroundStyle(green), frame({ height: bar, alignment: "bottom" })]}
            />
            <Rectangle modifiers={[frame({ height: 1 }), foregroundStyle({ type: "hierarchical", style: "tertiary" })]} />
            <RoundedRectangle
              cornerRadius={3}
              modifiers={[frame({ width: 20, height: day.down }), foregroundStyle(red), frame({ height: bar, alignment: "top" })]}
            />
            <Text modifiers={[font({ size: 13, weight: "medium" }), secondary, padding({ top: 2 })]}>{day.label}</Text>
            <Text modifiers={[font({ size: 17, weight: "semibold" }), monospacedDigit(), lineLimit(1), minimumScaleFactor(0.6), padding({ horizontal: 4 }), foregroundStyle(color(day.negative))]}>
              {day.amount}
            </Text>
          </VStack>
        ))}
      </HStack>
    </VStack>
  );
};

export default createWidget<TagesbudgetProps>("Tagesbudget", Tagesbudget, { amount: "–", caption: "Öffne fnnzhrn", negative: false, days: [] });
