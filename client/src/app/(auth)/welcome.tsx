import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StatusBar,
  ScrollView,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";

import {
  AQUA_DARK as BRAND,
  NAVY,
  GRAY_TEXT as GRAY,
  BORDER,
  GRADIENT_AQUA,
} from "../../lib/theme";
import { APP_NAME } from "../../constants/brand";

const LOGO = require("../../../assets/paani-wala-icon.png");

// Decorative bubbles floating in the gradient hero.
const BUBBLES = [
  { top: 30, left: 24, size: 14, opacity: 0.35 },
  { top: 90, left: 60, size: 8, opacity: 0.45 },
  { top: 50, right: 40, size: 18, opacity: 0.3 },
  { top: 140, right: 70, size: 10, opacity: 0.4 },
  { bottom: 50, left: 40, size: 12, opacity: 0.35 },
  { bottom: 30, right: 30, size: 16, opacity: 0.3 },
];

export default function WelcomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height: screenH } = useWindowDimensions();

  const heroH = Math.min(screenH * 0.38, 340);

  return (
    <View className="flex-1" style={{ backgroundColor: "#fff" }}>
      <StatusBar barStyle="light-content" backgroundColor="#06b6d4" />

      {/* ── Hero (code-only aqua gradient, no image asset) ───────────────── */}
      <LinearGradient
        colors={GRADIENT_AQUA}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          height: heroH + insets.top,
          borderBottomLeftRadius: 32,
          borderBottomRightRadius: 32,
          overflow: "hidden",
        }}
      >
        {BUBBLES.map((b, i) => (
          <View
            key={i}
            pointerEvents="none"
            style={{
              position: "absolute",
              top: b.top !== undefined ? b.top + insets.top : undefined,
              bottom: b.bottom,
              left: b.left,
              right: b.right,
              width: b.size,
              height: b.size,
              borderRadius: b.size / 2,
              backgroundColor: "#fff",
              opacity: b.opacity,
            }}
          />
        ))}

        <View
          style={{
            flex: 1,
            paddingTop: insets.top,
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
          }}
        >
          <Image
            source={LOGO}
            style={{
              width: 112,
              height: 112,
              borderRadius: 28,
            }}
            resizeMode="cover"
          />
          <Text
            style={{
              fontSize: 30,
              fontWeight: "800",
              color: "#fff",
              letterSpacing: 0.5,
            }}
          >
            {APP_NAME}
          </Text>
          <Text style={{ fontSize: 13, color: "#cffafe", letterSpacing: 0.3 }}>
            Fresh water, delivered fast
          </Text>
        </View>
      </LinearGradient>

      {/* ── Content ─────────────────────────────────────────────────────── */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: 28,
          paddingBottom: insets.bottom + 18,
        }}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View style={{ paddingTop: 22 }}>
          <Text
            style={{
              textAlign: "center",
              fontSize: 28,
              fontWeight: "800",
              color: NAVY,
              lineHeight: 36,
            }}
          >
            Pure Water,{"\n"}
            <Text style={{ color: BRAND }}>Delivered</Text> to Your Door
          </Text>

          {/* Drop divider */}
          <View className="flex-row items-center justify-center gap-2 mt-3">
            <View style={{ width: 26, height: 2, backgroundColor: BORDER }} />
            <Ionicons name="water" size={14} color={BRAND} />
            <View style={{ width: 26, height: 2, backgroundColor: BORDER }} />
          </View>

          <Text
            style={{
              textAlign: "center",
              fontSize: 14,
              color: GRAY,
              lineHeight: 21,
              marginTop: 14,
            }}
          >
            Order premium 20L drinking water jars in just a few taps. Fast
            delivery, easy subscriptions, and reliable service for your home or
            office.
          </Text>
        </View>

        {/* Spacer pushes the CTA cluster toward the bottom */}
        <View style={{ flex: 1, minHeight: 20 }} />

        <View style={{ gap: 14 }}>
          <TouchableOpacity
            onPress={() => router.push("/(auth)/register")}
            activeOpacity={0.9}
            style={{
              backgroundColor: BRAND,
              borderRadius: 16,
              paddingVertical: 17,
              paddingHorizontal: 20,
              flexDirection: "row",
              alignItems: "center",
              shadowColor: BRAND,
              shadowOpacity: 0.3,
              shadowRadius: 12,
              shadowOffset: { width: 0, height: 6 },
              elevation: 4,
            }}
          >
            <Ionicons name="person-add" size={20} color="#fff" />
            <Text
              style={{
                flex: 1,
                textAlign: "center",
                color: "#fff",
                fontSize: 16,
                fontWeight: "700",
              }}
            >
              Create an Account
            </Text>
            <Ionicons name="chevron-forward" size={18} color="#fff" />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.push("/(auth)/login")}
            activeOpacity={0.85}
            style={{
              backgroundColor: "#fff",
              borderRadius: 16,
              paddingVertical: 15,
              paddingHorizontal: 20,
              flexDirection: "row",
              alignItems: "center",
              borderWidth: 1.5,
              borderColor: BORDER,
            }}
          >
            <Ionicons name="person-outline" size={20} color={BRAND} />
            <Text
              style={{
                flex: 1,
                textAlign: "center",
                color: BRAND,
                fontSize: 15,
                fontWeight: "700",
              }}
            >
              I already have an account
            </Text>
            <Ionicons name="chevron-forward" size={18} color={BRAND} />
          </TouchableOpacity>
        </View>

        {/* Footer */}
        <View className="items-center" style={{ marginTop: 18 }}>
          <View className="flex-row items-center" style={{ gap: 5 }}>
            <Ionicons name="shield-checkmark" size={13} color={BRAND} />
            <Text style={{ color: GRAY, fontSize: 12 }}>
              By continuing, you agree to our
            </Text>
          </View>
          <Text style={{ fontSize: 12, marginTop: 2 }}>
            <Text style={{ color: BRAND, fontWeight: "600" }}>
              Terms of Service
            </Text>
            <Text style={{ color: GRAY }}> and </Text>
            <Text style={{ color: BRAND, fontWeight: "600" }}>
              Privacy Policy
            </Text>
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}
