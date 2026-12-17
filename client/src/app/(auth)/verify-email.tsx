import { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  StatusBar,
  StyleSheet,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { resendVerification } from "../../api/auth";
import {
  AQUA_DARK as BRAND,
  NAVY,
  GRAY_TEXT as GRAY,
  SKY,
  GREEN,
} from "../../lib/theme";

export default function VerifyEmailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ email?: string; devLink?: string }>();
  const email = params.email ?? "";

  const [sending, setSending] = useState(false);
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [devLink, setDevLink] = useState<string | undefined>(params.devLink);

  async function handleResend() {
    if (!email) return;
    setSending(true);
    try {
      const res = await resendVerification(email);
      setSentAt(Date.now());
      if (res.devLink) setDevLink(res.devLink);
    } catch {
      // Endpoint always responds ok; ignore transient errors silently.
      setSentAt(Date.now());
    } finally {
      setSending(false);
    }
  }

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="dark-content" backgroundColor={SKY} />
      <View style={[styles.body, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.iconCircle}>
          <Ionicons name="mail-unread-outline" size={40} color={BRAND} />
        </View>

        <Text style={styles.title}>Check your email</Text>
        <Text style={styles.subtitle}>
          We&apos;ve sent a verification link to
        </Text>
        <Text style={styles.email}>{email || "your email"}</Text>
        <Text style={styles.hint}>
          Tap the link in that email to activate your account, then come back
          and log in. The link expires in 24 hours.
        </Text>

        {sentAt ? (
          <View style={styles.sentBanner}>
            <Ionicons name="checkmark-circle" size={16} color={GREEN} />
            <Text style={styles.sentText}>A fresh link has been sent.</Text>
          </View>
        ) : null}

        {devLink ? (
          <TouchableOpacity
            style={styles.devButton}
            onPress={() => WebBrowser.openBrowserAsync(devLink)}
          >
            <Ionicons name="flask-outline" size={16} color={BRAND} />
            <Text style={styles.devText}>Open dev verification link</Text>
          </TouchableOpacity>
        ) : null}

        <View style={styles.spacer} />

        <TouchableOpacity
          style={[styles.primaryButton, sending && styles.buttonDisabled]}
          onPress={handleResend}
          disabled={sending || !email}
          activeOpacity={0.88}
        >
          {sending ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <>
              <Ionicons name="refresh-outline" size={18} color="#fff" />
              <Text style={styles.primaryText}>Resend email</Text>
            </>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => router.replace({ pathname: "/(auth)/login", params: { email } })}
          activeOpacity={0.8}
        >
          <Text style={styles.secondaryText}>Back to login</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#fff" },
  body: { flex: 1, paddingHorizontal: 28, alignItems: "center" },
  iconCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: SKY,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  title: { fontSize: 24, fontWeight: "800", color: NAVY, marginBottom: 8 },
  subtitle: { fontSize: 15, color: GRAY, textAlign: "center" },
  email: {
    fontSize: 16,
    fontWeight: "700",
    color: BRAND,
    textAlign: "center",
    marginTop: 4,
    marginBottom: 16,
  },
  hint: {
    fontSize: 14,
    color: GRAY,
    textAlign: "center",
    lineHeight: 21,
  },
  sentBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#F0FDF4",
    borderColor: "#BBF7D0",
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginTop: 20,
  },
  sentText: { fontSize: 13, color: "#166534", fontWeight: "600" },
  devButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 16,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#b2ebf2",
  },
  devText: { fontSize: 13, color: BRAND, fontWeight: "600" },
  spacer: { flex: 1 },
  primaryButton: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: BRAND,
    borderRadius: 16,
    paddingVertical: 16,
  },
  buttonDisabled: { opacity: 0.5 },
  primaryText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  secondaryButton: { paddingVertical: 16, alignItems: "center" },
  secondaryText: { fontSize: 14, fontWeight: "700", color: GRAY },
});
