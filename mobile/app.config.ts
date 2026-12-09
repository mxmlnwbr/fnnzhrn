import type { ConfigContext, ExpoConfig } from "expo/config";

/**
 * app.json plus what depends on the build. Associated Domains tie the app to fnnzhrn.ch, so iOS
 * suggests and saves the site's passwords in the sign-in (the site serves
 * /.well-known/apple-app-site-association). Apple allows them only for paid developer accounts,
 * so builds signed with a free personal team set FNNZHRN_PERSONAL_TEAM=1 to leave them out. The same goes
 * for the Tagesbudget widget, whose extension shares data with the app through an App Group, and for push
 * notifications (which wake the app to update the widget).
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  if (process.env.FNNZHRN_PERSONAL_TEAM === "1")
    return {
      ...(config as ExpoConfig),
      plugins: config.plugins
        ?.filter((p) => (Array.isArray(p) ? p[0] : p) !== "expo-widgets")
        .map((p) => ((Array.isArray(p) ? p[0] : p) === "expo-notifications" ? ["expo-notifications", { enableRemoteNotifications: false }] : p)),
    };
  return {
    ...(config as ExpoConfig),
    ios: { ...config.ios, associatedDomains: ["webcredentials:fnnzhrn.ch", "webcredentials:www.fnnzhrn.ch"] },
  };
};
