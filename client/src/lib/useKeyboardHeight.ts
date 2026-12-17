import { useEffect, useState } from "react";
import { Keyboard, Platform } from "react-native";

// Live on-screen keyboard height in px (0 when hidden). Used instead of
// KeyboardAvoidingView, which is unreliable in Expo Go on Android edge-to-edge
// (RN 0.83 / SDK 55 — see facebook/react-native#49759): we measure the keyboard
// directly and pad the composer up by this amount.
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const showEvt =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const show = Keyboard.addListener(showEvt, (e) =>
      setHeight(e.endCoordinates?.height ?? 0)
    );
    const hide = Keyboard.addListener(hideEvt, () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return height;
}
