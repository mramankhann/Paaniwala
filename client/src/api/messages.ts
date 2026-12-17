import { apiClient } from "./client";

export type ChatSenderRole = "buyer" | "seller";

export interface ChatSenderRef {
  _id: string;
  name?: string;
}

export interface ChatMessage {
  _id: string;
  order: string; // order id this message belongs to
  orderId?: string; // duplicated on socket payloads for easy filtering
  sender: ChatSenderRef;
  senderRole: ChatSenderRole;
  text: string;
  readAt: string | null;
  createdAt: string;
}

export interface UnreadCounts {
  counts: Record<string, number>; // orderId -> unread messages for me
  total: number;
}

export interface MessagePage {
  messages: ChatMessage[]; // chronological (oldest → newest)
  hasMore: boolean; // older messages exist before this page
}

// One page of chat history, newest-first via the optional `before` cursor
// (a message id). Returns messages oldest→newest plus hasMore for infinite
// scroll. Omit `before` for the most recent page.
export async function listMessages(
  orderId: string,
  opts: { before?: string; limit?: number } = {}
): Promise<MessagePage> {
  const params: Record<string, string | number> = {};
  if (opts.before) params.before = opts.before;
  if (opts.limit) params.limit = opts.limit;

  const res = await apiClient.get<{
    ok: boolean;
    messages: ChatMessage[];
    hasMore?: boolean;
  }>(`/api/messages/${orderId}`, { params });

  return { messages: res.data.messages ?? [], hasMore: !!res.data.hasMore };
}

export async function sendMessage(orderId: string, text: string) {
  const res = await apiClient.post<{ ok: boolean; message: ChatMessage }>(
    `/api/messages/${orderId}`,
    { text }
  );
  return res.data.message;
}

// Marks the counterparty's messages in this order as read. Returns how many
// rows were updated.
export async function markRead(orderId: string) {
  const res = await apiClient.post<{ ok: boolean; updated: number }>(
    `/api/messages/${orderId}/read`
  );
  return res.data.updated;
}

export async function getUnreadCounts(): Promise<UnreadCounts> {
  const res = await apiClient.get<{
    ok: boolean;
    counts: Record<string, number>;
    total: number;
  }>(`/api/messages/unread`);
  return { counts: res.data.counts ?? {}, total: res.data.total ?? 0 };
}
