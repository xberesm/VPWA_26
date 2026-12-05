import { request, type Channel, type Member } from '@/api';

export interface CreateChannelData {
  name: string;
  description: string;
  isPrivate: boolean;
}

export interface JoinChannelData {
  name: string;
  isPrivate: boolean;
}

export interface JoinChannelResult {
  message: string;
  data: Channel;
}

export interface ChannelDepartureResult {
  message: string;
  deleted: boolean;
}

// Odpoved pri /invite, /revoke a /kick
export interface ChannelModerationResult {
  message: string;
  banned?: boolean;
  votes?: number;
}

// UC2 - Moje kanaly
export async function getChannelsBackend(token: string): Promise<Channel[]> {
  return (await request<{ data: Channel[] }>('/channels', 'GET', token)).data;
}

// UC2 - Vytvorenie kanala
export async function createChannelBackend(
  token: string,
  data: CreateChannelData,
): Promise<Channel> {
  return (await request<{ data: Channel }>('/channels', 'POST', token, data)).data;
}

// UC2 - Verejne kanaly
export async function getPublicChannelsBackend(token: string): Promise<Channel[]> {
  return (await request<{ data: Channel[] }>('/channels/public', 'GET', token)).data;
}

// UC4 - /join
export function joinChannelBackend(token: string, data: JoinChannelData) {
  return request<JoinChannelResult>('/channels/join', 'POST', token, data);
}

// UC10 - Zoznam clenov
export async function getChannelMembersBackend(
  token: string,
  channelId: number,
): Promise<Member[]> {
  return (await request<{ data: Member[] }>(`/channels/${channelId}/members`, 'GET', token)).data;
}

// UC2 - Otvorenie pozvaneho kanala
export async function openChannelBackend(token: string, channelId: number): Promise<void> {
  await request(`/channels/${channelId}/open`, 'POST', token);
}

// UC5 - /cancel
export function cancelChannelBackend(token: string, channelId: number) {
  return request<ChannelDepartureResult>(`/channels/${channelId}/membership`, 'DELETE', token);
}

// UC4 - /quit
export function quitChannelBackend(token: string, channelId: number) {
  return request<ChannelDepartureResult>(`/channels/${channelId}`, 'DELETE', token);
}

// UC4 - /invite, /revoke, /kick nickname
export function moderateUserBackend(
  token: string,
  channelId: number,
  action: 'invite' | 'revoke' | 'kick',
  nickname: string,
) {
  return request<ChannelModerationResult>(`/channels/${channelId}/${action}`, 'POST', token, {
    nickname,
  });
}
