import * as ImagePicker from "expo-image-picker";

export type PickBase64Result =
  | { ok: true; dataUri: string }
  | { ok: false; reason: "canceled" | "denied" | "error"; message: string };

/**
 * Picks a square image from the photo library and returns it as a base64 data
 * URI, ready to upload to the backend. Used for the profile photo (which is
 * stored server-side so the other party sees it) and the seller's payment QR.
 *
 * Profile photos are intentionally NOT device-local: they live on the user
 * record so a buyer sees the seller's photo and vice-versa.
 */
export async function pickImageBase64(): Promise<PickBase64Result> {
  try {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      return {
        ok: false,
        reason: "denied",
        message:
          "Photo library permission is needed to choose an image. Enable it in Settings.",
      };
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      // Keep the base64 payload small — it's sent inline in the JSON body and
      // stored on the user record.
      quality: 0.6,
      base64: true,
    });

    if (result.canceled) {
      return { ok: false, reason: "canceled", message: "Selection canceled." };
    }

    const asset = result.assets[0];
    if (!asset.base64) {
      return {
        ok: false,
        reason: "error",
        message: "Could not read the image. Please try a different one.",
      };
    }

    const mime = asset.mimeType ?? "image/jpeg";
    return { ok: true, dataUri: `data:${mime};base64,${asset.base64}` };
  } catch (err: any) {
    return {
      ok: false,
      reason: "error",
      message: err?.message ?? "Could not pick an image. Please try again.",
    };
  }
}
