import { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StatusBar,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { forgotPassword } from "../../api/auth";
import {
  AQUA_DARK as BRAND,
  NAVY,
  GRAY_TEXT as GRAY,
  SKY,
} from "../../lib/theme";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ email?: string }>();

  const [email, setEmail] = useState(params.email ?? "");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [devLink, setDevLink] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);

  async function handleSend() {
    const trimmed = email.trim();
    if (!EMAIL_RE.test(trimmed)) {
      setError("Please enter a valid email address.");
      return;
    }
    setError(null);
    setSending(true);
    try {
      const res = await forgotPassword(trimmed);
      setSent(true);
      if (res.devLink) setDevLink(res.devLink);
    } catch {
      // Endpoint always responds ok to avoid enumeration; show the same
      // success state on transient errors so we don't leak account info.
      setSent(true);
    } finally {
      setSending(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <StatusBar barStyle="dark-content" backgroundColor={SKY} />
      <View
        style={[
          styles.body,
          { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 24 },
        ]}
      >
        <View style={styles.iconCircle}>
          <Ionicons
            name={sent ? "mail-unread-outline" : "lock-closed-outline"}
            size={40}
            color={BRAND}
          />
        </View>

        {sent ? (
          <>
            <Text style={styles.title}>Check your email</Text>
            <Text style={styles.subtitle}>
              If an account exists for
            </Text>
            <Text style={styles.email}>{email.trim()}</Text>
            <Text style={styles.hint}>
              we&apos;ve sent a link to reset your password. Tap it to choose a
              new password. The link expires in 1 hour.
            </Text>

            {devLink ? (
              <TouchableOpacity
                style={styles.devButton}
                onPress={() => WebBrowser.openBrowserAsync(devLink)}
              >
                <Ionicons name="flask-outline" size={16} color={BRAND} />
                <Text style={styles.devText}>Open dev reset link</Text>
              </TouchableOpacity>
            ) : null}

            <View style={styles.spacer} />

            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={() =>
                router.replace({
                  pathname: "/(auth)/login",
                  params: { email: email.trim() },
                })
              }
              activeOpacity={0.8}
            >
              <Text style={styles.secondaryText}>Back to login</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text style={styles.title}>Forgot password?</Text>
            <Text style={styles.hint}>
              Enter the email linked to your account and we&apos;ll send you a
              link to reset your password.
            </Text>

            <View style={styles.inputWrap}>
              <Ionicons name="mail-outline" size={18} color={GRAY} />
              <TextInput
                style={styles.input}
                placeholder="you@example.com"
                placeholderTextColor="#A8B4BF"
                value={email}
                onChangeText={(t) => {
                  setEmail(t);
                  if (error) setError(null);
                }}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                editable={!sending}
                returnKeyType="send"
                onSubmitEditing={handleSend}
              />
            </View>

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <View style={styles.spacer} />

            <TouchableOpacity
              style={[styles.primaryButton, sending && styles.buttonDisabled]}
              onPress={handleSend}
              disabled={sending}
              activeOpacity={0.88}
            >
              {sending ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <Ionicons name="paper-plane-outline" size={18} color="#fff" />
                  <Text style={styles.primaryText}>Send reset link</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={() => router.back()}
              activeOpacity={0.8}
            >
              <Text style={styles.secondaryText}>Back to login</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </KeyboardAvoidingView>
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
  inputWrap: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: SKY,
    borderColor: "#b2ebf2",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginTop: 24,
  },
  input: { flex: 1, fontSize: 15, color: NAVY },
  errorText: {
    alignSelf: "stretch",
    color: "#EF4444",
    fontSize: 13,
    fontWeight: "600",
    marginTop: 10,
  },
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
