import { TouchableOpacity, Text, ActivityIndicator } from "react-native";

interface ButtonProps {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: "primary" | "outline";
  className?: string;
}

export function Button({
  label,
  onPress,
  loading = false,
  disabled = false,
  variant = "primary",
  className = "",
}: ButtonProps) {
  const base = "rounded-2xl py-4 items-center justify-center flex-row gap-2";
  const primary = "bg-aqua-500 active:bg-aqua-600";
  const outline = "border border-aqua-500 bg-white active:bg-aqua-50";
  const disabledStyle = "opacity-50";

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.8}
      className={`${base} ${variant === "primary" ? primary : outline} ${disabled || loading ? disabledStyle : ""} ${className}`}
    >
      {loading && <ActivityIndicator color={variant === "primary" ? "#fff" : "#06b6d4"} />}
      <Text
        className={`text-base font-semibold ${variant === "primary" ? "text-white" : "text-aqua-600"}`}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}
