import "../global.css";

import { Stack } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import Toast from "react-native-toast-message";
import { AuthProvider } from "../lib/auth-context";
import PwaRegistration from "../lib/PwaRegistration";

// TODO(push): expo-notifications is disabled while we run in Expo Go, where
// importing it throws (Android, SDK 53+) and breaks route loading. Restore the
// imports, the foreground notification handler, and the notification-tap
// deep-link effect (inside RootLayout) after switching to a dev/production
// build.
//
// import { useEffect } from "react";
// import { router } from "expo-router";
// import * as Notifications from "expo-notifications";
//
// // Present incoming pushes as a banner even when the app is foregrounded.
// Notifications.setNotificationHandler({
//   handleNotification: async () => ({
//     shouldPlaySound: true,
//     shouldSetBadge: false,
//     shouldShowBanner: true,
//     shouldShowList: true,
//   }),
// });

export default function RootLayout() {
  // TODO(push): re-enable notification-tap deep-linking with the dev build.
  // When the user taps an order notification, deep-link to that order screen.
  // The backend sends { url, orderId } in the notification data payload.
  // useEffect(() => {
  //   const sub = Notifications.addNotificationResponseReceivedListener(
  //     (response) => {
  //       const data = response.notification.request.content.data as {
  //         url?: string;
  //         orderId?: string;
  //       };
  //       if (data?.url && data?.orderId) {
  //         router.push({
  //           pathname: data.url as never,
  //           params: { id: data.orderId },
  //         });
  //       }
  //     }
  //   );
  //   return () => sub.remove();
  // }, []);

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <Stack screenOptions={{ headerShown: false }} />
        <PwaRegistration />
        <Toast />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
