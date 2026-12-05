import { request, type Message } from '@/api';

export interface MessagesPage {
  data: Message[];
  hasMore: boolean;
}

// UC7 - Historia sprav (strankovanie podla beforeId)
export function getMessagesBackend(
  token: string,
  channelId: number,
  beforeId?: number,
  limit = 20,
): Promise<MessagesPage> {
  const query = new URLSearchParams({ limit: String(limit) });

  if (beforeId !== undefined) {
    query.set('beforeId', String(beforeId));
  }

  return request<MessagesPage>(`/channels/${channelId}/messages?${query.toString()}`, 'GET', token);
}

// UC3 + UC6 - Odoslanie spravy
export async function sendMessageBackend(
  token: string,
  channelId: number,
  text: string,
): Promise<Message> {
  return (
    await request<{ data: Message }>(`/channels/${channelId}/messages`, 'POST', token, { text })
  ).data;
}
