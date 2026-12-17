import { Tabs } from "expo-router";
import { SellerTabBar } from "../../components/ui/SellerTabBar";

export default function SellerLayout() {
  return (
    <Tabs
      tabBar={(props) => <SellerTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="orders" options={{ title: "Orders" }} />
      <Tabs.Screen name="earnings" options={{ title: "Earnings" }} />
      <Tabs.Screen name="profile" options={{ title: "Profile" }} />

      {/* Hidden from tab bar but still routable */}
      <Tabs.Screen name="order-detail" options={{ href: null }} />
      <Tabs.Screen name="delivery-flow" options={{ href: null }} />
      <Tabs.Screen name="chat" options={{ href: null }} />
      <Tabs.Screen name="edit-profile" options={{ href: null }} />
      <Tabs.Screen name="service-area" options={{ href: null }} />
      <Tabs.Screen name="availability" options={{ href: null }} />
      <Tabs.Screen name="inventory" options={{ href: null }} />
      <Tabs.Screen name="jar-pickups" options={{ href: null }} />
      <Tabs.Screen name="statements" options={{ href: null }} />
      <Tabs.Screen name="statement" options={{ href: null }} />
      <Tabs.Screen name="reviews" options={{ href: null }} />
      <Tabs.Screen name="notifications" options={{ href: null }} />
      <Tabs.Screen name="support" options={{ href: null }} />
      <Tabs.Screen name="support-chat" options={{ href: null }} />
    </Tabs>
  );
}
