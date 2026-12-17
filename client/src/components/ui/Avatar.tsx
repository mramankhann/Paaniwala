import { View, Text, Image, StyleProp, ViewStyle, ImageStyle } from "react-native";

// Derive up-to-2-letter initials from a name, e.g. "Ramesh Kumar" -> "RK".
function initials(name?: string | null, fallback = "?"): string {
  if (!name) return fallback;
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback;
  const chars = parts.slice(0, 2).map((w) => w[0]).join("");
  return chars.toUpperCase() || fallback;
}

interface AvatarProps {
  /** base64 data URI or remote URL. Falls back to initials when empty/null. */
  uri?: string | null;
  /** Used to compute initials when there's no image. */
  name?: string | null;
  /** Diameter in px (also drives the initials font size). */
  size?: number;
  /** Background of the initials circle. */
  bg?: string;
  /** Initials text colour. */
  color?: string;
  /** Corner radius; defaults to a full circle. */
  rounded?: number;
  /** Shown when there's no image and no usable name. */
  fallback?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Shared profile picture. Renders the image when a uri is present, otherwise a
 * coloured circle with the user's initials. Uses inline styles (no NativeWind)
 * so it's safe to drop in anywhere, including inside gradients.
 */
export function Avatar({
  uri,
  name,
  size = 48,
  bg = "#E0F2FE",
  color = "#0E7490",
  rounded,
  fallback = "?",
  style,
}: AvatarProps) {
  const radius = rounded ?? size / 2;

  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={[
          { width: size, height: size, borderRadius: radius, backgroundColor: bg },
          style as StyleProp<ImageStyle>,
        ]}
      />
    );
  }

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: bg,
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      <Text style={{ color, fontWeight: "700", fontSize: Math.round(size * 0.4) }}>
        {initials(name, fallback)}
      </Text>
    </View>
  );
}
