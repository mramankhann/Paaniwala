import { Tabs } from "expo-router";
import { BuyerTabBar } from "../../components/ui/BuyerTabBar";

export default function BuyerLayout() {
  return (
    <Tabs
      tabBar={(props) => <BuyerTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="orders" options={{ title: "Orders" }} />
      <Tabs.Screen name="support" options={{ title: "Support" }} />
      <Tabs.Screen name="profile" options={{ title: "Profile" }} />

      {/* Hidden from tab bar but still routable via router.push */}
      <Tabs.Screen name="nearby" options={{ href: null }} />
      <Tabs.Screen name="seller" options={{ href: null }} />
      <Tabs.Screen name="checkout" options={{ href: null }} />
      <Tabs.Screen name="order-detail" options={{ href: null }} />
      <Tabs.Screen name="chat" options={{ href: null }} />
      <Tabs.Screen name="addresses" options={{ href: null }} />
      <Tabs.Screen name="edit-profile" options={{ href: null }} />
      <Tabs.Screen name="notifications" options={{ href: null }} />
      <Tabs.Screen name="jar-returns" options={{ href: null }} />
      <Tabs.Screen name="support-chat" options={{ href: null }} />
    </Tabs>
  );
}
