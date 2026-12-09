import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { useColorScheme } from "react-native";

import { authClient } from "@/lib/auth-client";
// Defines the background tasks; they must exist as soon as the code loads, also when iOS starts the app in the background.
import { disableBackground, enableBackground } from "@/lib/background";

SplashScreen.preventAutoHideAsync();

/**
 * Signed in and approved: the tools. Signed in but not approved yet: the waiting screen. Signed out: the sign-in
 * screen. Better Auth's session decides which.
 */
export default function RootLayout() {
  const scheme = useColorScheme();
  const { data: session, isPending } = authClient.useSession();
  // The last settled answer. Better Auth checks the session again whenever the app comes back to the
  // foreground (e.g. after Face ID for Password AutoFill); hiding the screens during that check would
  // rebuild the sign-in screen and throw away what AutoFill just filled in.
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [approved, setApproved] = useState(false);

  useEffect(() => {
    if (isPending) return;
    setSignedIn(!!session);
    // `authorized` is set by hand on the server for approved members (see src/lib/auth.ts).
    setApproved(!!(session?.user as { authorized?: boolean } | undefined)?.authorized);
    SplashScreen.hideAsync();
  }, [isPending, session]);

  // Only the owner has the Tagesbudget widget, so only the owner's app keeps it current in the background.
  const owner = !!(session?.user as { owner?: boolean } | undefined)?.owner && !!(session?.user as { authorized?: boolean } | undefined)?.authorized;
  useEffect(() => {
    if (isPending) return;
    if (owner) enableBackground();
    else disableBackground();
  }, [isPending, owner]);

  if (signedIn === null) return null;
  return (
    <ThemeProvider value={scheme === "dark" ? DarkTheme : DefaultTheme}>
      {/* Dark icons on light screens and the reverse; Android otherwise keeps them white on white. */}
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={signedIn && approved}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="transaktion" options={{ presentation: "modal" }} />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && !approved}>
          <Stack.Screen name="wartet" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="login" />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}
