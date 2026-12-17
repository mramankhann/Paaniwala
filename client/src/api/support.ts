import { apiClient } from "./client";

export type SupportRole = "user" | "assistant";

export interface SupportMessage {
  role: SupportRole;
  content: string;
}

// Sends the running conversation to the AI support assistant and returns its
// reply. The backend grounds the answer in the buyer's recent orders. The last
// message in `messages` must be from the user.
//
// Uses a longer per-request timeout than the global apiClient default (15s):
// a non-streamed LLM reply can take 20-40s on the free tier, so the default
// would abort the request before the model finishes. Kept above the backend's
// own upstream timeout so the client receives the real response/error.
export async function sendSupportMessage(
  messages: SupportMessage[]
): Promise<string> {
  const res = await apiClient.post<{ ok: boolean; reply: string }>(
    "/api/support/chat",
    { messages },
    { timeout: 60000 }
  );
  return res.data.reply;
}
