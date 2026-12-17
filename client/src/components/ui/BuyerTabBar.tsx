import { useEffect, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Keyboard,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AQUA, GRAY_ICON } from "../../lib/theme";

// Tabs shown in the bar, split around the center "Order Now" FAB.
// Route names must match the Tabs.Screen names in (buyer)/_layout.tsx.
const LEFT: TabItem[] = [
  { name: "index", label: "Home", icon: "home-outline", iconActive: "home" },
  { name: "orders", label: "Orders", icon: "receipt-outline", iconActive: "receipt" },
];
const RIGHT: TabItem[] = [
  { name: "support", label: "Support", icon: "headset-outline", iconActive: "headset" },
  { name: "profile", label: "Profile", icon: "person-outline", iconActive: "person" },
];

interface TabItem {
  name: string;
  label: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  iconActive: React.ComponentProps<typeof Ionicons>["name"];
}

export function BuyerTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();

  // Hide the whole bar (and its floating FAB) while the keyboard is open, so it
  // never sits on top of a text field on chat / checkout / input screens.
  const [keyboardUp, setKeyboardUp] = useState(false);
  useEffect(() => {
    const showEvt =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const show = Keyboard.addListener(showEvt, () => setKeyboardUp(true));
    const hide = Keyboard.addListener(hideEvt, () => setKeyboardUp(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const focusedName = state.routes[state.index]?.name;

  if (keyboardUp) return null;

  function goTo(name: string) {
    const route = state.routes.find((r) => r.name === name);
    if (!route) return;
    const event = navigation.emit({
      type: "tabPress",
      target: route.key,
      canPreventDefault: true,
    });
    if (focusedName !== name && !event.defaultPrevented) {
      navigation.navigate(name as never);
    }
  }

  const renderTab = (item: TabItem) => {
    const active = focusedName === item.name;
    return (
      <TouchableOpacity
        key={item.name}
        onPress={() => goTo(item.name)}
        className="flex-1 items-center justify-center gap-0.5 pt-2"
        activeOpacity={0.7}
      >
        <Ionicons
          name={active ? item.iconActive : item.icon}
          size={22}
          color={active ? AQUA : GRAY_ICON}
        />
        <Text
          className="text-[11px] font-semibold"
          style={{ color: active ? AQUA : GRAY_ICON }}
        >
          {item.label}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <View
      className="flex-row bg-white border-t border-gray-100"
      style={{
        paddingBottom: Math.max(insets.bottom, 8),
        shadowColor: "#000",
        shadowOffset: { width: 0, height: -2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 12,
      }}
    >
      {LEFT.map(renderTab)}

      <View className="flex-1 items-center justify-end pb-1">
        <TouchableOpacity
          onPress={() => goTo("nearby")}
          activeOpacity={0.85}
          className="items-center"
          style={{ marginTop: -26 }}
        >
          <View
            className="w-14 h-14 rounded-full items-center justify-center border-4 border-white"
            style={{
              backgroundColor: AQUA,
              shadowColor: AQUA,
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.4,
              shadowRadius: 8,
              elevation: 8,
            }}
          >
            <Ionicons name="water" size={26} color="#fff" />
          </View>
          <Text className="text-[11px] font-semibold mt-0.5" style={{ color: AQUA }}>
            Order Now
          </Text>
        </TouchableOpacity>
      </View>

      {RIGHT.map(renderTab)}
    </View>
  );
}
