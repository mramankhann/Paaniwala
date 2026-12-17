import Toast from "react-native-toast-message";

type ToastOpts = {
  title: string;
  message?: string;
};

/** Non-blocking success banner (replaces success Alert.alert). */
export function toastSuccess({ title, message }: ToastOpts) {
  Toast.show({
    type: "success",
    text1: title,
    text2: message,
    visibilityTime: 2500,
    position: "top",
  });
}

/** Non-blocking error / validation banner (replaces error Alert.alert). */
export function toastError({ title, message }: ToastOpts) {
  Toast.show({
    type: "error",
    text1: title,
    text2: message,
    visibilityTime: 3500,
    position: "top",
  });
}

/** Neutral info banner. */
export function toastInfo({ title, message }: ToastOpts) {
  Toast.show({
    type: "info",
    text1: title,
    text2: message,
    visibilityTime: 2800,
    position: "top",
  });
}
