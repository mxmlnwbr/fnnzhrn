import { expoClient } from "@better-auth/expo/client";
import { createAuthClient } from "better-auth/react";
import * as SecureStore from "expo-secure-store";
import { API_URL } from "./config";

/**
 * The keychain, readable once the phone has been unlocked after starting, also while it's locked again: the
 * app fetches the budget in the background for the widget (src/lib/background.ts), e.g. right after paying.
 */
const keychain = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };
const storage = {
  getItem: (key: string) => SecureStore.getItem(key, keychain),
  getItemAsync: (key: string) => SecureStore.getItemAsync(key, keychain),
  setItem: (key: string, value: string) => SecureStore.setItem(key, value, keychain),
  setItemAsync: (key: string, value: string) => SecureStore.setItemAsync(key, value, keychain),
};

/** Sign-in against the web app's Better Auth; the session cookie is kept in the keychain. */
export const authClient = createAuthClient({
  baseURL: API_URL,
  plugins: [
    expoClient({
      scheme: "fnnzhrn",
      storagePrefix: "fnnzhrn",
      storage,
    }),
  ],
});
