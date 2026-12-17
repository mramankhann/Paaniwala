// TODO(push): expo-notifications is disabled while we run in Expo Go, where
// importing it throws (Android, SDK 53+) and breaks route loading. Re-enable
// everything below (imports + the original function body) after switching to a
// dev/production build.

// import { Platform } from "react-native";
// import Constants from "expo-constants";
// import * as Device from "expo-device";
// import * as Notifications from "expo-notifications";

// Registers this device for Expo push notifications and returns its Expo push
// token. Stubbed to always return null while running in Expo Go (see the
// TODO(push) note above); callers already treat null as "push not available".
export async function registerForPushNotificationsAsync(): Promise<
  string | null
> {
  return null;
}

/* Original implementation — restore together with the imports above:
export async function registerForPushNotificationsAsync(): Promise<
  string | null
> {
  // Push tokens are only issued on real hardware, never simulators/emulators.
  if (!Device.isDevice) return null;

  // Android 13+ requires a channel to exist before the permission prompt shows
  // and before a token can be fetched.
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "Order updates",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#06b6d4",
    });
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== "granted") return null;

  // projectId is populated by `eas init` into app.json (extra.eas.projectId).
  // Without it getExpoPushTokenAsync throws — treat as "push not configured".
  const projectId =
    Constants?.expoConfig?.extra?.eas?.projectId ??
    (Constants as { easConfig?: { projectId?: string } })?.easConfig?.projectId;
  if (!projectId) return null;

  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    return data;
  } catch {
    return null;
  }
}
*/
