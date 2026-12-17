import { SafeAreaView } from "react-native-safe-area-context";
import { ReactNode } from "react";

interface ScreenProps {
  children: ReactNode;
  className?: string;
}

export function Screen({ children, className = "" }: ScreenProps) {
  return (
    <SafeAreaView className={`flex-1 bg-white ${className}`}>
      {children}
    </SafeAreaView>
  );
}
