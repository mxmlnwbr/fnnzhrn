import { Box, Column, Row, Text } from "@expo/ui/jetpack-compose";
import { background, cornerRadius, fillMaxSize, fillMaxWidth, height, paddingAll, size, width } from "@expo/ui/jetpack-compose/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";

import type { TagesbudgetProps } from "./Tagesbudget.types";

export type { TagesbudgetDay, TagesbudgetProps } from "./Tagesbudget.types";

/**
 * The Tagesbudget widget on Android (Jetpack Compose through Glance), laid out like the medium iOS widget
 * (Tagesbudget.tsx): what can still be spent today, and below it today and the next two days if nothing more
 * is spent, each with a bar above the line (left over) or below it (overspent). Android widgets get no
 * timeline, so it only moves on when the app sends new values.
 */
const Tagesbudget = (props: TagesbudgetProps, environment: WidgetEnvironment) => {
  "widget";
  // Everything a widget uses has to be inside it.
  const dark = environment.colorScheme === "dark";
  const red = dark ? "#ff6b6b" : "#c93434";
  const green = dark ? "#3ddc84" : "#0d8048";
  const fg = dark ? "#f2f4f3" : "#141716";
  const muted = dark ? "#9aa29e" : "#5d6661";
  const bar = 26;
  // Glance ignores fillMaxWidth's fraction and expo-widgets has no weight(), so the three columns get a fixed
  // width that fits the widget's 250dp minimum.
  const column = 82;

  return (
    <Column
      horizontalAlignment="center"
      verticalArrangement="center"
      modifiers={[fillMaxSize(), background(dark ? "#1b1f1d" : "#f4f5f4"), cornerRadius(22), paddingAll(12)]}>
      {props.days.length === 0 && (
        <Text color={muted} style={{ fontSize: 13 }}>
          Heute verfügbar
        </Text>
      )}
      <Text color={props.negative ? red : fg} maxLines={1} style={{ fontSize: 34, fontWeight: "800" }}>
        {props.amount}
      </Text>
      {props.days.length === 0 && (
        <Text color={muted} style={{ fontSize: 12 }}>
          {props.caption}
        </Text>
      )}
      {props.days.length > 0 && (
        <Row horizontalArrangement="center" modifiers={[fillMaxWidth()]}>
          {props.days.map((day) => (
            <Column key={day.label} horizontalAlignment="center" modifiers={[width(column)]}>
              <Box contentAlignment="bottomCenter" modifiers={[fillMaxWidth(), height(bar)]}>
                {day.up > 0 && <Box modifiers={[size(20, day.up), background(green), cornerRadius(3)]} />}
              </Box>
              <Box modifiers={[fillMaxWidth(), height(1), background(muted)]} />
              <Box contentAlignment="topCenter" modifiers={[fillMaxWidth(), height(bar)]}>
                {day.down > 0 && <Box modifiers={[size(20, day.down), background(red), cornerRadius(3)]} />}
              </Box>
              <Text color={muted} style={{ fontSize: 13, fontWeight: "500" }}>
                {day.label}
              </Text>
              <Text color={day.negative ? red : fg} maxLines={1} style={{ fontSize: 14, fontWeight: "600" }}>
                {day.amount}
              </Text>
            </Column>
          ))}
        </Row>
      )}
    </Column>
  );
};

export default createWidget<TagesbudgetProps>("Tagesbudget", Tagesbudget, { amount: "–", caption: "Öffne fnnzhrn", negative: false, days: [] });
