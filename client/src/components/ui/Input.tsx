import { useState } from "react";
import {
  TextInput,
  TextInputProps,
  View,
  Text,
  TouchableOpacity,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  required?: boolean;
  leftIcon?: keyof typeof Ionicons.glyphMap;
  passwordToggle?: boolean;
}

export function Input({
  label,
  error,
  required,
  leftIcon,
  passwordToggle,
  className = "",
  secureTextEntry,
  ...props
}: InputProps) {
  const [hidden, setHidden] = useState(!!secureTextEntry);
  const isSecure = passwordToggle ? hidden : secureTextEntry;
  const fieldBorder = error
    ? "border-red-400 web:focus-within:border-red-600 web:focus-within:ring-red-600"
    : "border-aqua-100 focus:border-aqua-400 web:focus-within:border-aqua-700 web:focus-within:ring-aqua-700";

  return (
    <View className="gap-1">
      {label ? (
        <Text className="text-sm font-medium text-gray-700">
          {label}
          {required ? <Text className="text-red-500"> *</Text> : null}
        </Text>
      ) : null}
      <View
        className={`flex-row items-center border rounded-2xl bg-white px-3 web:focus-within:ring-1 ${fieldBorder}`}
      >
        {leftIcon ? (
          <Ionicons
            name={leftIcon}
            size={18}
            color="#9ca3af"
            style={{ marginRight: 8 }}
          />
        ) : null}
        <TextInput
          className={`flex-1 py-3.5 text-base text-gray-900 web:focus:outline-none web:autofill:shadow-[inset_0_0_0_1000px_white] ${className}`}
          secureTextEntry={isSecure}
          {...props}
        />
        {passwordToggle ? (
          <TouchableOpacity
            onPress={() => setHidden((v) => !v)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons
              name={hidden ? "eye-off-outline" : "eye-outline"}
              size={20}
              color="#9ca3af"
            />
          </TouchableOpacity>
        ) : null}
      </View>
      {error ? <Text className="text-xs text-red-500">{error}</Text> : null}
    </View>
  );
}
