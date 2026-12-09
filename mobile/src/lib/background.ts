import type { Budget } from "@core/budget";
import * as BackgroundTask from "expo-background-task";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";

import { deleteJson, getJson, postJson, setPushToken } from "./api";
import { authClient } from "./auth-client";
import { updateTagesbudgetWidget } from "./tagesbudget-widget";

/**
 * Keeps the owner's Tagesbudget widget current while the app is closed, in two ways:
 *
 * - A silent push from the server whenever the budget changes elsewhere: a payment Apple Pay reported
 *   (/api/bank/tap), a Revolut sync, an entry on the website. The app wakes in the background for a few
 *   seconds, fetches the budget and hands it to the widget.
 * - A background task iOS and Android run every half hour or so (when exactly is up to them): it syncs Revolut
 *   and updates the widget, so card payments show up without opening the app.
 *
 * The tasks are defined here, when the app's code loads (they must be, also for a launch in the background),
 * and registered for the owner only (enableBackground).
 */
const PUSH_TASK = "fnnzhrn-budget-push";
const REFRESH_TASK = "fnnzhrn-budget-refresh";

/** Screens that hold the budget and want what the background fetched; see onBudget. */
const listeners = new Set<(budget: Budget) => void>();

/** Calls `listener` with each budget fetched in the background. Returns the unsubscribe. */
export function onBudget(listener: (budget: Budget) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Fetches the budget, with Revolut synced first when `sync`, and gives it to the widget (and any open screen). */
export async function refreshBudget(sync: boolean): Promise<Budget | null> {
  if (!authClient.getCookie()) return null;
  let { data } = await getJson<{ data: Budget }>("/api/budget");
  if (sync) {
    // Revolut may be unlinked or its consent expired; the widget still gets the rest.
    data = await postJson<{ data: Budget }>("/api/bank/sync", { data })
      .then((r) => r.data)
      .catch(() => data);
  }
  updateTagesbudgetWidget(data, true);
  for (const listener of listeners) listener(data);
  return data;
}

TaskManager.defineTask(PUSH_TASK, async () => {
  await refreshBudget(false).catch(() => null);
});

TaskManager.defineTask(REFRESH_TASK, async () => {
  try {
    await refreshBudget(true);
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

const isOn = (task: string) => TaskManager.isTaskRegisteredAsync(task).catch(() => false);

/**
 * For the owner: asks for this device's push token, sends it to the server and registers both tasks. Silent
 * pushes need no permission prompt. Without push (Expo Go, a personal-team build, Android without Firebase set
 * up) only the periodic task runs.
 */
export async function enableBackground() {
  if (Platform.OS !== "ios" && Platform.OS !== "android") return;
  try {
    if (!(await isOn(REFRESH_TASK))) await BackgroundTask.registerTaskAsync(REFRESH_TASK, { minimumInterval: 30 });
  } catch {}
  try {
    if (!(await isOn(PUSH_TASK))) await Notifications.registerTaskAsync(PUSH_TASK);
    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    setPushToken(token);
    await postJson("/api/push", { token, platform: Platform.OS });
  } catch {}
}

/** Stops both tasks; with `forget`, also tells the server to stop pushing to this device (needs the session, so before signing out). */
export async function disableBackground(forget = false) {
  if (Platform.OS !== "ios" && Platform.OS !== "android") return;
  if (forget) {
    try {
      const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
      const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
      await deleteJson("/api/push", { token });
    } catch {}
  }
  setPushToken(null);
  if (await isOn(REFRESH_TASK)) await BackgroundTask.unregisterTaskAsync(REFRESH_TASK).catch(() => {});
  if (await isOn(PUSH_TASK)) await Notifications.unregisterTaskAsync(PUSH_TASK).catch(() => {});
}

/** Calls `listener` when a silent push about the budget arrives while the app is open (the task only runs in the background). */
export function onBudgetPush(listener: () => void) {
  const sub = Notifications.addNotificationReceivedListener((n) => {
    if ((n.request.content.data as { kind?: string } | undefined)?.kind === "budget") listener();
  });
  return () => sub.remove();
}
