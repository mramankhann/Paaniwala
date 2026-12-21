import { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Link, useRouter, useLocalSearchParams } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Input } from "../../components/ui/Input";
import { registerUser, UserRole } from "../../api/auth";
import {
  lookupCurrentWebArea,
  requestCurrentLocation,
  type Coords,
} from "../../lib/location";
import { APP_NAME } from "../../constants/brand";
import { toastError } from "../../lib/toast";

import {
  AQUA_DARK as BRAND,
  AQUA_DEEP as BRAND_DARK,
  NAVY,
  GRAY_TEXT as GRAY,
  GRAY_LIGHT,
  BORDER,
  SKY,
  SKY_DEEP,
  GRADIENT_AQUA,
} from "../../lib/theme";

// Semantic (non-brand) tokens — unchanged by the aqua theme.
const GREEN = "#10b981";
const GREEN_BG = "#F0FDF4";
const GREEN_BORDER = "#BBF7D0";
const RED = "#EF4444";
const RED_BG = "#FEF2F2";

// ─── Hero height ─────────────────────────────────────────────────────────────
const HERO_H = 180; // gradient hero (no image asset)

interface FormErrors {
  name?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  phone?: string;
  businessAddress?: string;
  location?: string;
}

const ROLES: {
  value: UserRole;
  label: string;
  sub: string;
  icon: keyof typeof Ionicons.glyphMap;
  emoji: string;
}[] = [
    {
      value: "buyer",
      label: "Buyer",
      sub: "I want to order water jars",
      icon: "bag-handle-outline",
      emoji: "🛒",
    },
    {
      value: "seller",
      label: "Seller",
      sub: "I want to sell water jars",
      icon: "storefront-outline",
      emoji: "🏪",
    },
  ];

// ─── Small presentational helpers ────────────────────────────────────────────
function SectionLabel({ children }: { children: string }) {
  return (
    <Text
      style={{
        fontSize: 11,
        fontWeight: "700",
        letterSpacing: 1.2,
        color: GRAY_LIGHT,
        textTransform: "uppercase",
        marginBottom: 10,
      }}
    >
      {children}
    </Text>
  );
}

function SectionHeading({ children }: { children: string }) {
  return (
    <Text
      style={{
        fontSize: 17,
        fontWeight: "700",
        color: NAVY,
        marginBottom: 14,
      }}
    >
      {children}
    </Text>
  );
}

function Divider({ label = "or" }: { label?: string }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginVertical: 20,
      }}
    >
      <View style={{ flex: 1, height: 1, backgroundColor: BORDER }} />
      <Text style={{ fontSize: 13, color: GRAY_LIGHT, fontWeight: "500" }}>
        {label}
      </Text>
      <View style={{ flex: 1, height: 1, backgroundColor: BORDER }} />
    </View>
  );
}

// ─── Main screen ─────────────────────────────────────────────────────────────
export default function RegisterScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ email?: string; role?: UserRole }>();

  const [name, setName] = useState("");
  const [email, setEmail] = useState(params.email ?? "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<UserRole>(params.role ?? "buyer");
  const [businessName, setBusinessName] = useState("");
  const [businessAddress, setBusinessAddress] = useState("");
  const [coords, setCoords] = useState<Coords | null>(null);
  const [placeName, setPlaceName] = useState<string | null>(null);
  const [areaOverride, setAreaOverride] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [submissionError, setSubmissionError] = useState<{
    message: string;
    alreadyRegistered: boolean;
  } | null>(null);

  // ── helpers ──────────────────────────────────────────────────────────────
  async function captureLocation() {
    setLocating(true);
    const result = await requestCurrentLocation();
    if (result.ok) {
      const label = Platform.OS === "web" && !result.placeName
        ? await lookupCurrentWebArea(result.coords)
        : result.placeName;
      setCoords(result.coords);
      setPlaceName(label);
      setErrors((e) => ({ ...e, location: undefined }));
    } else {
      setCoords(null);
      setPlaceName(null);
      toastError({ title: "Location needed", message: result.message });
    }
    setAreaOverride(null);
    setLocating(false);
  }

  function validate(): boolean {
    const next: FormErrors = {};
    if (name.trim().length < 2) next.name = "Enter your full name";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      next.email = "Enter a valid email";
    if (password.length < 6) next.password = "Password must be 6+ characters";
    if (!confirmPassword) next.confirmPassword = "Please confirm your password";
    else if (confirmPassword !== password)
      next.confirmPassword = "Passwords do not match";
    const phoneDigits = phone.trim().replace(/\s/g, "");
    if (!phoneDigits) next.phone = "Phone number is required";
    else if (!/^\+?[0-9]{10,15}$/.test(phoneDigits))
      next.phone = "Enter a valid phone number";
    if (role === "seller") {
      if (!businessAddress.trim())
        next.businessAddress = "Business address is required for sellers";
      if (!coords)
        next.location =
          "Sellers must share their location so buyers can find them";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleRegister() {
    setSubmissionError(null);
    if (!validate()) return;
    setLoading(true);
    try {
      const { email: registeredEmail } = await registerUser({
        name: name.trim(),
        email: email.trim(),
        password,
        role,
        phone: phone.trim(),
        location: coords ?? undefined,
        businessName:
          role === "seller" ? businessName.trim() || name.trim() : undefined,
        businessAddress:
          role === "seller" ? businessAddress.trim() : undefined,
      });
      // Account created but unverified — send the user to enter the OTP.
      router.replace({
        pathname: "/(auth)/verify-otp",
        params: { email: registeredEmail || email.trim() },
      });
    } catch (err: unknown) {
      const response = (err as { response?: { status?: number; data?: { error?: string } } })?.response;
      const alreadyRegistered = response?.status === 409;
      setSubmissionError({
        alreadyRegistered,
        message: alreadyRegistered
          ? "An account already exists for this email. Sign in to continue."
          : response?.data?.error ?? "Couldn't create the account. Please try again in a moment.",
      });
    } finally {
      setLoading(false);
    }
  }

  // ── derived state ────────────────────────────────────────────────────────
  const phoneDigits = phone.trim().replace(/\s/g, "");
  const phoneValid = /^\+?[0-9]{10,15}$/.test(phoneDigits);

  const canSubmit =
    name.trim().length >= 2 &&
    email.trim().length > 0 &&
    password.length >= 6 &&
    confirmPassword === password &&
    phoneValid &&
    (role !== "seller" || (businessAddress.trim().length > 0 && !!coords));

  // ── render ───────────────────────────────────────────────────────────────
  return (
    <View style={{ flex: 1, backgroundColor: "#fff" }}>
      <StatusBar barStyle="light-content" backgroundColor="#06b6d4" />

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        >
          {/* ─── Hero header (aqua gradient, no image asset) ─────────────── */}
          <LinearGradient
            colors={GRADIENT_AQUA}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ height: HERO_H + insets.top }}
          >
            <View
              style={{
                flex: 1,
                paddingTop: insets.top,
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
              }}
            >
              <View
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 22,
                  backgroundColor: "rgba(255,255,255,0.22)",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="water" size={34} color="#fff" />
              </View>
              <Text style={{ fontSize: 24, fontWeight: "800", color: "#fff" }}>
                Join {APP_NAME}
              </Text>
              <Text style={{ fontSize: 13, color: "#cffafe" }}>
                Create your account in a minute
              </Text>
            </View>

            {/* Back button — floating */}
            <TouchableOpacity
              onPress={() => router.back()}
              style={{
                position: "absolute",
                top: insets.top + 10,
                left: 16,
                zIndex: 10,
                width: 38,
                height: 38,
                borderRadius: 19,
                backgroundColor: "rgba(255,255,255,0.88)",
                alignItems: "center",
                justifyContent: "center",
                shadowColor: "#000",
                shadowOpacity: 0.12,
                shadowRadius: 6,
                shadowOffset: { width: 0, height: 2 },
                elevation: 3,
              }}
            >
              <Ionicons name="arrow-back" size={20} color={NAVY} />
            </TouchableOpacity>
          </LinearGradient>

          {/* ─── Card body ────────────────────────────────────────────────── */}
          <View
            style={{
              marginTop: -24,
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
              backgroundColor: "#fff",
              paddingTop: 28,
              paddingHorizontal: 20,
            }}
          >
            {/* ── Role picker ─────────────────────────────────────────────── */}
            <Text
              style={{
                fontSize: 14,
                fontWeight: "600",
                color: NAVY,
                textAlign: "center",
                marginBottom: 16,
                letterSpacing: 0.2,
              }}
            >
              I am registering as
            </Text>

            <View style={{ flexDirection: "row", gap: 12, marginBottom: 28 }}>
              {ROLES.map((r) => {
                const selected = role === r.value;
                return (
                  <TouchableOpacity
                    key={r.value}
                    onPress={() => setRole(r.value)}
                    activeOpacity={0.8}
                    style={{
                      flex: 1,
                      borderRadius: 18,
                      borderWidth: selected ? 2 : 1.5,
                      borderColor: selected ? BRAND : SKY_DEEP,
                      backgroundColor: selected ? "#ecfeff" : "#FAFDFE",
                      paddingVertical: 18,
                      paddingHorizontal: 12,
                      alignItems: "center",
                      // card shadow when selected
                      shadowColor: selected ? BRAND : "transparent",
                      shadowOpacity: selected ? 0.18 : 0,
                      shadowRadius: 10,
                      shadowOffset: { width: 0, height: 4 },
                      elevation: selected ? 4 : 0,
                    }}
                  >
                    {/* Radio dot — top right */}
                    <View
                      style={{
                        position: "absolute",
                        top: 12,
                        right: 12,
                        width: 18,
                        height: 18,
                        borderRadius: 9,
                        borderWidth: 2,
                        borderColor: selected ? BRAND : BORDER,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: selected ? BRAND : "#fff",
                      }}
                    >
                      {selected ? (
                        <Ionicons name="checkmark" size={11} color="#fff" />
                      ) : null}
                    </View>

                    {/* Icon badge */}
                    <View
                      style={{
                        width: 52,
                        height: 52,
                        borderRadius: 16,
                        backgroundColor: selected ? "#cffafe" : SKY,
                        alignItems: "center",
                        justifyContent: "center",
                        marginBottom: 10,
                      }}
                    >
                      <Ionicons
                        name={r.icon}
                        size={26}
                        color={selected ? BRAND : GRAY}
                      />
                    </View>

                    <Text
                      style={{
                        fontSize: 15,
                        fontWeight: "700",
                        color: selected ? BRAND : NAVY,
                        marginBottom: 3,
                      }}
                    >
                      {r.label}
                    </Text>
                    <Text
                      style={{
                        fontSize: 11,
                        color: selected ? BRAND_DARK : GRAY,
                        textAlign: "center",
                        lineHeight: 15,
                        opacity: 0.85,
                      }}
                    >
                      {r.sub}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* ── Account details form ────────────────────────────────────── */}
            <SectionHeading>Create Account</SectionHeading>

            <View style={{ gap: 12 }}>
              <Input
                leftIcon="person-outline"
                placeholder="Full Name"
                autoCapitalize="words"
                value={name}
                onChangeText={(t) => {
                  setName(t);
                  if (errors.name) setErrors((e) => ({ ...e, name: undefined }));
                }}
                error={errors.name}
              />

              <Input
                leftIcon="call-outline"
                placeholder="Phone Number"
                keyboardType="phone-pad"
                maxLength={15}
                value={phone}
                onChangeText={(t) => {
                  setPhone(t);
                  if (errors.phone)
                    setErrors((e) => ({ ...e, phone: undefined }));
                }}
                error={errors.phone}
              />

              <Input
                leftIcon="mail-outline"
                placeholder="Email Address"
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                value={email}
                onChangeText={(t) => {
                  setEmail(t);
                  setSubmissionError(null);
                  if (errors.email)
                    setErrors((e) => ({ ...e, email: undefined }));
                }}
                error={errors.email}
              />

              <Input
                leftIcon="lock-closed-outline"
                placeholder="Password"
                secureTextEntry
                passwordToggle
                value={password}
                onChangeText={(t) => {
                  setPassword(t);
                  if (errors.password)
                    setErrors((e) => ({ ...e, password: undefined }));
                }}
                error={errors.password}
              />

              <Input
                leftIcon="shield-checkmark-outline"
                placeholder="Confirm Password"
                secureTextEntry
                passwordToggle
                value={confirmPassword}
                onChangeText={(t) => {
                  setConfirmPassword(t);
                  if (errors.confirmPassword)
                    setErrors((e) => ({
                      ...e,
                      confirmPassword: undefined,
                    }));
                }}
                error={errors.confirmPassword}
              />
            </View>

            {/* ── Seller-only block ─────────────────────────────────────── */}
            {role === "seller" && (
              <View
                style={{
                  marginTop: 20,
                  gap: 12,
                  backgroundColor: GREEN_BG,
                  borderRadius: 18,
                  padding: 16,
                  borderWidth: 1.5,
                  borderColor: GREEN_BORDER,
                }}
              >
                {/* Section header */}
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    marginBottom: 2,
                  }}
                >
                  <View
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 8,
                      backgroundColor: GREEN,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Ionicons name="business-outline" size={15} color="#fff" />
                  </View>
                  <Text
                    style={{ fontSize: 14, fontWeight: "700", color: NAVY }}
                  >
                    Business Details
                  </Text>
                </View>

                <Input
                  leftIcon="storefront-outline"
                  placeholder="Business Name (optional)"
                  autoCapitalize="words"
                  value={businessName}
                  onChangeText={setBusinessName}
                />
                <Input
                  leftIcon="location-outline"
                  placeholder="Business Address"
                  multiline
                  value={businessAddress}
                  onChangeText={(t) => {
                    setBusinessAddress(t);
                    if (errors.businessAddress)
                      setErrors((e) => ({
                        ...e,
                        businessAddress: undefined,
                      }));
                  }}
                  error={errors.businessAddress}
                />
              </View>
            )}

            {/* ── Location card ───────────────────────────────────────────── */}
            <View
              style={{
                marginTop: 20,
                borderRadius: 18,
                overflow: "hidden",
                borderWidth: 1.5,
                borderColor: coords
                  ? GREEN
                  : errors.location
                    ? "#FCA5A5"
                    : BORDER,
              }}
            >
              {/* Top strip */}
              <View
                style={{
                  backgroundColor: coords
                    ? GREEN_BG
                    : errors.location
                      ? RED_BG
                      : SKY,
                  padding: 14,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <View
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 13,
                    backgroundColor: coords ? GREEN : BRAND,
                    alignItems: "center",
                    justifyContent: "center",
                    shadowColor: coords ? GREEN : BRAND,
                    shadowOpacity: 0.3,
                    shadowRadius: 6,
                    shadowOffset: { width: 0, height: 2 },
                    elevation: 2,
                  }}
                >
                  <Ionicons
                    name={coords ? "checkmark-circle" : "location"}
                    size={22}
                    color="#fff"
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text
                    style={{ fontSize: 14, fontWeight: "700", color: NAVY }}
                  >
                    {coords ? "Location captured ✓" : "Share your location"}
                  </Text>
                  {areaOverride === null ? (
                    <Text style={{ fontSize: 12, color: GRAY, marginTop: 3, lineHeight: 17 }}>
                      {coords
                        ? placeName ?? "Area name unavailable. You can continue."
                        : role === "seller"
                          ? "Required so nearby buyers can find you."
                          : "Helps us show water sellers close to you."}
                    </Text>
                  ) : null}
                  {Platform.OS === "web" && coords ? (
                    <View style={{ gap: 8, marginTop: 6 }}>
                      {areaOverride === null ? (
                        <TouchableOpacity
                          accessibilityRole="button"
                          disabled={locating}
                          onPress={() => setAreaOverride(placeName ?? "")}
                          style={{ alignSelf: "flex-start" }}
                        >
                          <Text style={{ color: BRAND, fontSize: 12, fontWeight: "700" }}>
                            {placeName ? "Update area name" : "Enter area name"}
                          </Text>
                        </TouchableOpacity>
                      ) : (
                        <>
                          <Input
                            label="Area name"
                            accessibilityLabel="Area name"
                            placeholder="Neighborhood or locality"
                            editable={!locating}
                            value={areaOverride}
                            onChangeText={setAreaOverride}
                          />
                          <Text style={{ fontSize: 12, color: GRAY }}>
                            This name is shown on this screen only. Your map pin stays in the same place.
                          </Text>
                        </>
                      )}
                      <Link
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${coords.lat},${coords.lng}`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: BRAND, fontSize: 12, fontWeight: "700" }}
                      >
                        Check pin in Google Maps
                      </Link>
                    </View>
                  ) : null}
                  {errors.location ? (
                    <Text
                      style={{ fontSize: 12, color: RED, marginTop: 4 }}
                    >
                      {errors.location}
                    </Text>
                  ) : null}
                </View>
              </View>

              {/* Bottom action */}
              <TouchableOpacity
                disabled={locating}
                onPress={captureLocation}
                style={{
                  paddingVertical: 13,
                  alignItems: "center",
                  justifyContent: "center",
                  flexDirection: "row",
                  gap: 6,
                  backgroundColor: coords ? "#fff" : BRAND,
                }}
              >
                {locating ? (
                  <ActivityIndicator
                    size="small"
                    color={coords ? GREEN : "#fff"}
                  />
                ) : (
                  <Ionicons
                    name={coords ? "refresh-outline" : "navigate-outline"}
                    size={16}
                    color={coords ? GREEN : "#fff"}
                  />
                )}
                <Text
                  style={{
                    fontSize: 14,
                    fontWeight: "600",
                    color: coords ? GREEN : "#fff",
                  }}
                >
                  {locating
                    ? "Getting location…"
                    : coords
                      ? "Re-detect location"
                      : "Use my current location"}
                </Text>
              </TouchableOpacity>
            </View>

            {/* ── Primary CTA ─────────────────────────────────────────────── */}
            {submissionError && (
              <View style={styles.submissionError}>
                <Text accessibilityRole="alert" style={styles.submissionErrorText}>
                  {submissionError.message}
                </Text>
                {submissionError.alreadyRegistered && (
                  <TouchableOpacity
                    accessibilityRole="link"
                    onPress={() => router.replace({
                      pathname: "/(auth)/login",
                      params: { email: email.trim() },
                    })}
                  >
                    <Text style={styles.submissionErrorLink}>Go to Sign In</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
            <TouchableOpacity
              disabled={!canSubmit || loading}
              onPress={handleRegister}
              activeOpacity={0.88}
              style={{
                marginTop: 24,
                borderRadius: 16,
                paddingVertical: 17,
                paddingHorizontal: 24,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                backgroundColor: BRAND,
                opacity: !canSubmit || loading ? 0.48 : 1,
              }}
            >
              {loading ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <Text
                    style={{
                      color: "#fff",
                      fontSize: 16,
                      fontWeight: "700",
                      letterSpacing: 0.3,
                    }}
                  >
                    Create Account
                  </Text>
                  <View
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 14,
                      backgroundColor: "rgba(255,255,255,0.22)",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Ionicons name="arrow-forward" size={16} color="#fff" />
                  </View>
                </>
              )}
            </TouchableOpacity>

            {/* ── Divider ─────────────────────────────────────────────────── */}
            <Divider />



            {/* ── Footer link ─────────────────────────────────────────────── */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 4,
                marginTop: 24,
              }}
            >
              <Text style={{ fontSize: 14, color: GRAY }}>
                Already have an account?
              </Text>
              <TouchableOpacity
                onPress={() => router.replace("/(auth)/login")}
                hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
              >
                <Text
                  style={{
                    fontSize: 14,
                    fontWeight: "700",
                    color: BRAND,
                    textDecorationLine: "underline",
                  }}
                >
                  Sign In
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  submissionError: {
    marginTop: 16,
    padding: 12,
    borderRadius: 12,
    backgroundColor: RED_BG,
    gap: 6,
  },
  submissionErrorText: { color: "#991B1B", fontSize: 14 },
  submissionErrorLink: {
    color: BRAND_DARK,
    fontSize: 14,
    fontWeight: "700",
    textDecorationLine: "underline",
  },
});
