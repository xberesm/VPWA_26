export const SERVER_URL = import.meta.env.QCLI_SERVER_URL || 'http://localhost:3333';
const API_URL = `${SERVER_URL}/api/v1`;

export type UserStatus = 'online' | 'dnd' | 'offline';

export interface User {
  id: number;
  username: string;
  email: string;
  status: UserStatus;
}

export interface Channel {
  id: number;
  name: string;
  description: string;
  isPrivate: boolean;
  ownerId: number;
  invited: boolean;
  lastActivityAt?: string | null;
}

export interface Member {
  id: number;
  username: string;
  isOwner: boolean;
  status: UserStatus;
}

export interface Message {
  id: number;
  channelId: number;
  author: string;
  text: string;
  createdAt: string;
  mentionedUserIds: number[];
}

// Spolocna funkcia pre komunikaciu s AdonisJS backendom
export async function request<T>(
  path: string,
  method: 'GET' | 'POST' | 'DELETE',
  token?: string | null,
  body?: unknown,
): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  const result: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const error = result as {
      message?: string;
      errors?: { message: string }[];
    } | null;

    throw new Error(
      error?.errors?.[0]?.message ?? error?.message ?? `API error: ${response.status}`,
    );
  }

  return result as T;
}
