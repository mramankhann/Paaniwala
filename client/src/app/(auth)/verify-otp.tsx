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
import { resendVerification, verifyOtp } from "../../api/auth";
import { useAuth } from "../../lib/auth-context";
import {
  AQUA_DARK as BRAND,
  NAVY,
  GRAY_TEXT as GRAY,
  SKY,
  GREEN,
  BORDER,
} from "../../lib/theme";

export default function VerifyOtpScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { signIn } = useAuth();
  const params = useLocalSearchParams<{ email?: string }>();
  const email = params.email ?? "";

  const [otp, setOtp] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [sending, setSending] = useState(false);
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [error, setError] = useState("");

  async function handleVerify() {
    if (!email || otp.trim().length !== 6) {
      setError("Enter the 6-digit code from your email.");
      return;
    }
    setError("");
    setVerifying(true);
    try {
      const { token, user } = await verifyOtp(email, otp.trim());
      await signIn(token, user);
      // Go straight to the role home — no success popup / login hop.
      router.replace(user.role === "seller" ? "/(seller)" : "/(buyer)");
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data
          ?.error ?? "Could not verify that code. Try again.";
      setError(msg);
    } finally {
      setVerifying(false);
    }
  }

  async function handleResend() {
    if (!email) return;
    setSending(true);
    setError("");
    try {
      await resendVerification(email);
      setSentAt(Date.now());
    } catch {
      setSentAt(Date.now());
    } finally {
      setSending(false);
    }
  }

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="dark-content" backgroundColor={SKY} />
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View
          style={[
            styles.body,
            { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 24 },
          ]}
        >
          <View style={styles.iconCircle}>
            <Ionicons name="keypad-outline" size={40} color={BRAND} />
          </View>

          <Text style={styles.title}>Enter verification code</Text>
          <Text style={styles.subtitle}>We&apos;ve sent a 6-digit OTP to</Text>
          <Text style={styles.email}>{email || "your email"}</Text>
          <Text style={styles.hint}>
            Enter the code below to activate your account. It expires in 10
            minutes.
          </Text>

          <TextInput
            style={styles.otpInput}
            value={otp}
            onChangeText={(t) => {
              setOtp(t.replace(/\D/g, "").slice(0, 6));
              if (error) setError("");
            }}
            keyboardType="number-pad"
            maxLength={6}
            placeholder="••••••"
            placeholderTextColor="#94a3b8"
            textAlign="center"
            autoFocus
            editable={!verifying}
          />

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          {sentAt ? (
            <View style={styles.sentBanner}>
              <Ionicons name="checkmark-circle" size={16} color={GREEN} />
              <Text style={styles.sentText}>A fresh code has been sent.</Text>
            </View>
          ) : null}

          <View style={styles.spacer} />

          <TouchableOpacity
            style={[
              styles.primaryButton,
              (verifying || otp.length !== 6) && styles.buttonDisabled,
            ]}
            onPress={handleVerify}
            disabled={verifying || otp.length !== 6 || !email}
            activeOpacity={0.88}
          >
            {verifying ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <>
                <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />
                <Text style={styles.primaryText}>Verify & continue</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.resendButton, sending && styles.buttonDisabled]}
            onPress={handleResend}
            disabled={sending || !email}
            activeOpacity={0.88}
          >
            {sending ? (
              <ActivityIndicator color={BRAND} size="small" />
            ) : (
              <>
                <Ionicons name="refresh-outline" size={18} color={BRAND} />
                <Text style={styles.resendText}>Resend code</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={() =>
              router.replace({ pathname: "/(auth)/login", params: { email } })
            }
            activeOpacity={0.8}
          >
            <Text style={styles.secondaryText}>Back to login</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#fff" },
  flex1: { flex: 1 },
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
    marginBottom: 24,
  },
  otpInput: {
    alignSelf: "stretch",
    borderWidth: 1.5,
    borderColor: BORDER,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 20,
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: 10,
    color: NAVY,
    backgroundColor: "#F8FAFC",
  },
  errorText: {
    marginTop: 12,
    fontSize: 13,
    fontWeight: "600",
    color: "#DC2626",
    textAlign: "center",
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
    marginTop: 16,
  },
  sentText: { fontSize: 13, color: "#166534", fontWeight: "600" },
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
  resendButton: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 16,
    paddingVertical: 14,
    marginTop: 10,
    borderWidth: 1.5,
    borderColor: BRAND,
  },
  buttonDisabled: { opacity: 0.5 },
  primaryText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  resendText: { color: BRAND, fontSize: 15, fontWeight: "700" },
  secondaryButton: { paddingVertical: 16, alignItems: "center" },
  secondaryText: { fontSize: 14, fontWeight: "700", color: GRAY },
});
