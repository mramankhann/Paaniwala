import { useCallback, useState } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Input } from "../../components/ui/Input";
import { loginUser } from "../../api/auth";
import { toastError } from "../../lib/toast";
import { useAuth } from "../../lib/auth-context";
import { API_URL } from "../../constants/config";
import { APP_NAME } from "../../constants/brand";

import {
  AQUA_DARK as BRAND,
  NAVY,
  GRAY_TEXT as GRAY,
  GRAY_LIGHT,
  BORDER,
  GRADIENT_AQUA,
} from "../../lib/theme";

const LOGO = require("../../../assets/paani-wala-icon.png");

const HERO_H = 240;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Decorative bubbles floating in the gradient hero.
const BUBBLES = [
  { top: 40, left: 30, size: 14, opacity: 0.35 },
  { top: 100, left: 70, size: 8, opacity: 0.45 },
  { top: 60, right: 50, size: 18, opacity: 0.3 },
  { top: 150, right: 90, size: 10, opacity: 0.4 },
  { top: 190, left: 40, size: 12, opacity: 0.35 },
  { top: 200, right: 36, size: 16, opacity: 0.3 },
];

// ─── Small reusable pieces ────────────────────────────────────────────────────
function Divider() {
  return (
    <View style={styles.dividerRow}>
      <View style={styles.dividerLine} />
      <Text style={styles.dividerText}>or</Text>
      <View style={styles.dividerLine} />
    </View>
  );
}

function SocialButton({
  icon,
  iconColor,
  label,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  label: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={styles.socialButton}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={20} color={iconColor} />
      <Text style={styles.socialButtonText}>{label}</Text>
    </TouchableOpacity>
  );
}

function Bubbles() {
  return (
    <>
      {BUBBLES.map((b, i) => (
        <View
          key={i}
          pointerEvents="none"
          style={{
            position: "absolute",
            top: b.top,
            left: b.left,
            width: b.size,
            height: b.size,
            borderRadius: b.size / 2,
            backgroundColor: "#fff",
            opacity: b.opacity,
          }}
        />
      ))}
    </>
  );
}



// ─── Main screen ─────────────────────────────────────────────────────────────
export default function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { signIn } = useAuth();
  const params = useLocalSearchParams<{ email?: string }>();

  const [email, setEmail] = useState(params.email ?? "");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({ email: "", password: "" });

  const validate = useCallback((): boolean => {
    const next = { email: "", password: "" };
    if (!EMAIL_RE.test(email.trim())) next.email = "Enter a valid email";
    if (password.length < 6) next.password = "Password must be 6+ characters";
    setErrors(next);
    return !next.email && !next.password;
  }, [email, password]);

  const handleLogin = useCallback(async () => {
    if (!validate()) return;
    setLoading(true);
    if (__DEV__) {
      console.log(`[login] POST ${API_URL}/api/auth/login`);
    }
    try {
      const { token, user } = await loginUser(email.trim(), password);
      await signIn(token, user);
      router.replace("/");
    } catch (err: unknown) {
      const ax = err as {
        response?: { status?: number; data?: { error?: string; needsVerification?: boolean } };
        message?: string;
        code?: string;
      };
      const status = ax.response?.status;
      const data = ax.response?.data;
      // No HTTP response = phone can't reach the API (wrong host, backend down,
      // firewall, or EXPO_PUBLIC_API_URL=localhost on a physical device).
      const unreachable =
        !ax.response &&
        (ax.code === "ECONNABORTED" ||
          ax.code === "ERR_NETWORK" ||
          /network|timeout/i.test(ax.message ?? ""));
      if (__DEV__) {
        console.log("[login] failed", {
          api: API_URL,
          status: status ?? null,
          code: ax.code,
          message: ax.message,
          error: data?.error,
        });
      }
      const msg = unreachable
        ? `Can't reach the local server at ${API_URL}. Start the backend (port 8085), use the same Wi‑Fi as this PC, and allow TCP 8085 in Windows Firewall.`
        : data?.error ?? "Something went wrong. Please try again.";

      if (status === 403 && data?.needsVerification) {
        const openVerification = () => router.replace({
          pathname: "/(auth)/verify-otp",
          params: { email: email.trim() },
        });
        if (Platform.OS === "web") {
          openVerification();
          return;
        }
        Alert.alert(
          "Verify your email",
          msg,
          [
            { text: "Cancel", style: "cancel" },
            {
              text: "Enter OTP",
              onPress: openVerification,
            },
          ]
        );
      } else if (status === 404) {
        if (Platform.OS === "web") {
          setErrors((previous) => ({ ...previous, email: msg }));
          return;
        }
        Alert.alert("Not registered", msg, [
          { text: "Cancel", style: "cancel" },
          {
            text: "Sign up",
            onPress: () =>
              router.replace({
                pathname: "/(auth)/register",
                params: { email: email.trim() },
              }),
          },
        ]);
      } else {
        toastError({ title: "Couldn't log in", message: msg });
      }
    } finally {
      setLoading(false);
    }
  }, [email, password, router, signIn, validate]);

  const canSubmit = email.trim().length > 0 && password.length >= 6;

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" backgroundColor="#06b6d4" />

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? insets.top : 0}
        style={styles.flex1}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        >
          {/* ─── Hero section (aqua gradient, no image asset) ────────────── */}
          <LinearGradient
            colors={GRADIENT_AQUA}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.hero, { height: HERO_H + insets.top }]}
          >
            <Bubbles />

            <TouchableOpacity
              onPress={() => router.back()}
              style={[styles.backButton, { top: insets.top + 12 }]}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="arrow-back" size={20} color={NAVY} />
            </TouchableOpacity>

            <View style={[styles.heroContent, { paddingTop: insets.top }]}>
              <Image
                source={LOGO}
                style={styles.heroLogo}
                resizeMode="cover"
              />
              <Text style={styles.heroBrand}>{APP_NAME}</Text>
              <Text style={styles.heroTitle}>Welcome back</Text>
              <Text style={styles.heroSubtitle}>
                Log in to order fresh water in seconds
              </Text>
            </View>
          </LinearGradient>

          {/* ─── Form card ───────────────────────────────────────────────── */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Sign In</Text>
           

            <View style={styles.inputGroup}>
              <Input
                leftIcon="mail-outline"
                placeholder="Email"
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                value={email}
                onChangeText={(t) => {
                  setEmail(t);
                  if (errors.email) setErrors((e) => ({ ...e, email: "" }));
                }}
                error={errors.email}
                autoFocus
              />

              <Input
                leftIcon="lock-closed-outline"
                placeholder="Password"
                secureTextEntry
                passwordToggle
                autoComplete="password"
                value={password}
                onChangeText={(t) => {
                  setPassword(t);
                  if (errors.password) setErrors((e) => ({ ...e, password: "" }));
                }}
                error={errors.password}
              />
            </View>

            <TouchableOpacity
              onPress={() =>
                router.push({
                  pathname: "/(auth)/forgot-password",
                  params: { email },
                })
              }
              style={styles.forgotButton}
              accessibilityRole="button"
            >
              <Text style={styles.forgotText}>Forgot Password?</Text>
            </TouchableOpacity>

            <TouchableOpacity
              disabled={!canSubmit || loading}
              onPress={handleLogin}
              activeOpacity={0.88}
              accessibilityRole="button"
              accessibilityState={{ disabled: !canSubmit || loading }}
              style={[styles.signInButton, (!canSubmit || loading) && styles.signInButtonDisabled]}
            >
              {loading ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <Text style={styles.signInText}>Sign In</Text>
                  <Ionicons name="chevron-forward" size={20} color="#fff" />
                </>
              )}
            </TouchableOpacity>

            <Divider />



            <View style={styles.footerRow}>
              <Text style={styles.footerText}>Don't have an account?</Text>
              <TouchableOpacity
                onPress={() => router.replace("/(auth)/register")}
                hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                accessibilityRole="button"
              >
                <Text style={styles.footerLink}>Create an Account</Text>
              </TouchableOpacity>
            </View>


          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#fff" },
  flex1: { flex: 1 },

  hero: { overflow: "hidden" },
  heroContent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  heroLogo: {
    width: 72,
    height: 72,
    borderRadius: 20,
    marginBottom: 2,
  },
  heroBrand: {
    fontSize: 18,
    fontWeight: "800",
    color: "#fff",
    letterSpacing: 0.3,
  },
  heroTitle: { fontSize: 26, fontWeight: "800", color: "#fff" },
  heroSubtitle: { fontSize: 13, color: "#cffafe" },
  backButton: {
    position: "absolute",
    left: 16,
    zIndex: 10,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  heroLeftContent: { position: "absolute", left: 20, right: "46%", zIndex: 2 },

  logoRow: { flexDirection: "row", alignItems: "center", gap: 7, marginBottom: 4 },
  logoBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: BRAND,
    alignItems: "center",
    justifyContent: "center",
  },
  logoText: { marginTop: 15, fontSize: 18, fontWeight: "800", color: NAVY, letterSpacing: 0.2 },
  tagline: { fontSize: 12, color: GRAY, marginBottom: 24, letterSpacing: 0.2 },
  heading: { fontSize: 26, fontWeight: "800", lineHeight: 32, marginBottom: 8 },
  subheading: { fontSize: 13, color: GRAY, lineHeight: 18 },

  card: {
    marginTop: -24,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: "#fff",
    paddingTop: 28,
    paddingHorizontal: 20,
    overflow: "hidden",
  },
  cardTitle: { fontSize: 22, fontWeight: "700", color: NAVY, marginBottom: 8 },
  devApiHint: {
    fontSize: 11,
    color: GRAY_LIGHT,
    marginBottom: 16,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  inputGroup: { gap: 12 },

  forgotButton: { alignSelf: "flex-end", marginTop: 10, marginBottom: 4 },
  forgotText: { fontSize: 13, fontWeight: "600", color: BRAND },

  signInButton: {
    marginTop: 16,
    borderRadius: 16,
    paddingVertical: 17,
    paddingHorizontal: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: BRAND,
  },
  signInButtonDisabled: { opacity: 0.48 },
  signInText: { color: "#fff", fontSize: 16, fontWeight: "700", letterSpacing: 0.3 },

  dividerRow: { flexDirection: "row", alignItems: "center", gap: 12, marginVertical: 20 },
  dividerLine: { flex: 1, height: 1, backgroundColor: BORDER },
  dividerText: { fontSize: 13, color: GRAY_LIGHT, fontWeight: "500" },

  socialGroup: { gap: 12 },
  socialButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: BORDER,
    paddingVertical: 14,
    backgroundColor: "#fff",
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 0,
  },
  socialButtonText: { fontSize: 14, fontWeight: "600", color: NAVY },

  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    marginTop: 28,
    marginBottom: 40,
  },
  footerText: { fontSize: 14, color: GRAY },
  footerLink: { fontSize: 14, fontWeight: "700", color: BRAND, textDecorationLine: "underline" },

});
