import { defineStore, acceptHMRUpdate } from 'pinia';
import { computed, ref } from 'vue';

import type { Channel, Member, Message, UserStatus } from '@/api';
import { useAuthStore } from '@/stores/auth';
import { usePresenceStore } from '@/stores/presence';
import { connectSocket, disconnectSocket, getSocket } from '@/api/socket';

import {
  getChannelsBackend,
  createChannelBackend,
  getPublicChannelsBackend,
  joinChannelBackend,
  getChannelMembersBackend,
  openChannelBackend,
  cancelChannelBackend,
  quitChannelBackend,
  moderateUserBackend,
} from '@/api/channelsApi';

import { getMessagesBackend, sendMessageBackend } from '@/api/messagesApi';

// UC11 - rozpisana sprava ineho clena
export interface TypingEntry {
  userId: number;
  nickname: string;
  text: string;
}

export const useMessagesStore = defineStore('messages', () => {
  const auth = useAuthStore();

  const channels = ref<Channel[]>([]);
  const activeChannelId = ref<number | null>(null);
  const messagesByChannel = ref<Record<number, Message[]>>({});
  const hasMoreByChannel = ref<Record<number, boolean>>({});
  const members = ref<Member[]>([]);
  const typingByChannel = ref<Record<number, Record<number, TypingEntry>>>({});

  const activeChannel = computed(() =>
    channels.value.find((channel) => channel.id === activeChannelId.value),
  );

  const activeMessages = computed(() =>
    activeChannelId.value === null ? [] : (messagesByChannel.value[activeChannelId.value] ?? []),
  );

  const activeHasMore = computed(
    () => activeChannelId.value !== null && !!hasMoreByChannel.value[activeChannelId.value],
  );

  const activeTyping = computed(() =>
    Object.values(
      activeChannelId.value === null ? {} : (typingByChannel.value[activeChannelId.value] ?? {}),
    ),
  );

  function requireToken(): string {
    if (!auth.token) {
      throw new Error('Please log in first.');
    }

    return auth.token;
  }

  function requireActive(): number {
    if (activeChannelId.value === null) {
      throw new Error('Select a channel first.');
    }

    return activeChannelId.value;
  }

  // Prida spravy bez duplicit, zoradene podla id
  function mergeMessages(channelId: number, incoming: Message[]) {
    const byId = new Map<number, Message>();

    for (const message of [...(messagesByChannel.value[channelId] ?? []), ...incoming]) {
      byId.set(message.id, message);
    }

    messagesByChannel.value[channelId] = [...byId.values()].sort((a, b) => a.id - b.id);
  }

  // UC3 + UC7 + UC9 - Najnovsie spravy; ak nenadvazuju na nacitane (napr. po offline),
  // historia sa nacita odznova, aby v nej nebola diera
  async function loadLatestMessages(channelId: number) {
    const page = await getMessagesBackend(requireToken(), channelId);
    const existing = messagesByChannel.value[channelId] ?? [];

    const existingIds = new Set(existing.map((message) => message.id));
    const hasOverlap = page.data.some((message) => existingIds.has(message.id));

    if (!existing.length || !hasOverlap) {
      messagesByChannel.value[channelId] = [];
      hasMoreByChannel.value[channelId] = page.hasMore;
    }

    mergeMessages(channelId, page.data);
  }

  // UC7 - Starsie spravy pre infinite scroll
  async function loadOlder(channelId: number): Promise<boolean> {
    const existing = messagesByChannel.value[channelId];

    if (existing === undefined) {
      await loadLatestMessages(channelId);
      return !hasMoreByChannel.value[channelId];
    }

    const oldestMessage = existing[0];

    if (!hasMoreByChannel.value[channelId] || !oldestMessage) {
      return true;
    }

    const page = await getMessagesBackend(requireToken(), channelId, oldestMessage.id);

    mergeMessages(channelId, page.data);
    hasMoreByChannel.value[channelId] = page.hasMore;

    return !page.hasMore;
  }

  // UC3 + UC6 - Posielanie sprav
  async function send(channelId: number, text: string): Promise<void> {
    const trimmedText = text.trim();

    if (!trimmedText) {
      throw new Error('Message cannot be empty.');
    }

    const message = await sendMessageBackend(requireToken(), channelId, trimmedText);

    mergeMessages(channelId, [message]);
  }

  // UC2 - Nacitanie mojich kanalov (aj po navrate do stavu online)
  async function loadChannels() {
    channels.value = await getChannelsBackend(requireToken());

    const allowedIds = new Set(channels.value.map((channel) => channel.id));

    // Odstranime kanaly, z ktorych sme odisli, boli sme vyhodeni, alebo zanikli
    for (const key of Object.keys(messagesByChannel.value)) {
      if (!allowedIds.has(Number(key))) {
        delete messagesByChannel.value[Number(key)];
        delete hasMoreByChannel.value[Number(key)];
      }
    }

    if (activeChannelId.value === null || !allowedIds.has(activeChannelId.value)) {
      activeChannelId.value = channels.value[0]?.id ?? null;
    }

    if (activeChannelId.value !== null) {
      await Promise.all([loadMembers(), loadLatestMessages(activeChannelId.value)]);
    } else {
      members.value = [];
    }
  }

  // UC10 - Clenovia aktivneho kanala
  async function loadMembers() {
    members.value =
      activeChannelId.value === null
        ? []
        : await getChannelMembersBackend(requireToken(), activeChannelId.value);
  }

  // UC2 - Otvorenie kanala (zrusi zvyraznenie pozvanky)
  async function selectChannel(channelId: number) {
    const channel = channels.value.find((c) => c.id === channelId);

    if (!channel) {
      throw new Error('Channel is not in your channel list.');
    }

    if (channel.invited) {
      await openChannelBackend(requireToken(), channelId);
      channel.invited = false;
    }

    if (activeChannelId.value !== channelId) {
      sendTyping('');
      activeChannelId.value = channelId;
      await Promise.all([loadMembers(), loadLatestMessages(channelId)]);
    }
  }

  // UC2 - Vytvorenie kanala cez UI
  async function createChannel(name: string, description: string, isPrivate: boolean) {
    const channel = await createChannelBackend(requireToken(), {
      name: name.trim().replace(/^#/, '').toLowerCase(),
      description,
      isPrivate,
    });

    await loadChannels();
    await selectChannel(channel.id);
  }

  // UC2 - Verejne kanaly
  function getPublicChannels(): Promise<Channel[]> {
    return getPublicChannelsBackend(requireToken());
  }

  // UC11 - odoslanie rozpisaneho textu ostatnym clenom
  let lastTyping: { channelId: number; text: string } | null = null;

  function sendTyping(text: string) {
    const channelId = text ? activeChannelId.value : (lastTyping?.channelId ?? null);

    if (channelId === null || (!text && !lastTyping?.text)) return;
    if (lastTyping?.channelId === channelId && lastTyping.text === text) return;

    lastTyping = { channelId, text };
    getSocket()?.emit('typing', { channelId, text });
  }

  // UC2, UC3, UC8, UC9, UC11 - real-time udalosti zo servera
  async function start() {
    const socket = connectSocket(requireToken());
    const presence = usePresenceStore();

    socket.on('message:new', (payload: { channelName: string; message: Message }) => {
      const { message } = payload;

      if (messagesByChannel.value[message.channelId] !== undefined) {
        mergeMessages(message.channelId, [message]);
      }

      // Odoslana sprava ukonci pisanie autora
      const typing = typingByChannel.value[message.channelId];
      const author = Object.values(typing ?? {}).find((t) => t.nickname === message.author);
      if (typing && author) delete typing[author.userId];

      presence.notify(payload.channelName, message);
    });

    socket.on('channels:changed', () => void loadChannels().catch(() => undefined));

    socket.on('members:changed', ({ channelId }: { channelId: number }) => {
      if (channelId === activeChannelId.value) void loadMembers().catch(() => undefined);
    });

    socket.on(
      'typing',
      ({ channelId, userId, nickname, text }: TypingEntry & { channelId: number }) => {
        if (userId === auth.user?.id) return;

        const typing = (typingByChannel.value[channelId] ??= {});

        if (text) typing[userId] = { userId, nickname, text };
        else delete typing[userId];
      },
    );

    socket.on('user:status', ({ userId, status }: { userId: number; status: UserStatus }) => {
      const member = members.value.find((m) => m.id === userId);
      if (member) member.status = status;
    });

    // Po vypadku spojenia dotiahneme zmeny
    socket.io.on('reconnect', () => void loadChannels().catch(() => undefined));

    await loadChannels();
  }

  // UC4 - IRC prikazy z prikazoveho riadku
  async function runCommand(input: string): Promise<string> {
    const args = input.trim().split(/\s+/);
    const command = args[0]?.toLowerCase();
    const parameter = args[1];

    switch (command) {
      case '/join': {
        if (!parameter || args.length > 3 || (args[2] && args[2].toLowerCase() !== 'private')) {
          throw new Error('Usage: /join channelName [private]');
        }

        const result = await joinChannelBackend(requireToken(), {
          name: parameter.replace(/^#/, '').toLowerCase(),
          isPrivate: args[2]?.toLowerCase() === 'private',
        });

        await loadChannels();
        await selectChannel(result.data.id);

        return result.message;
      }

      case '/list': {
        if (args.length !== 1) {
          throw new Error('Usage: /list');
        }

        requireActive();
        await loadMembers();

        return `Members: ${members.value
          .map((member) => member.username + (member.isOwner ? ' (owner)' : ''))
          .join(', ')}`;
      }

      case '/cancel':
      case '/quit': {
        if (args.length !== 1) {
          throw new Error(`Usage: ${command}`);
        }

        const channelId = requireActive();
        const result =
          command === '/cancel'
            ? await cancelChannelBackend(requireToken(), channelId)
            : await quitChannelBackend(requireToken(), channelId);

        await loadChannels();

        return result.message;
      }

      case '/invite':
      case '/revoke':
      case '/kick': {
        if (!parameter || args.length !== 2) {
          throw new Error(`Usage: ${command} nickname`);
        }

        const nickname = parameter.replace(/^@/, '').toLowerCase();

        if (!/^[a-z0-9_]{3,50}$/.test(nickname)) {
          throw new Error('Invalid nickname.');
        }

        const result = await moderateUserBackend(
          requireToken(),
          requireActive(),
          command.slice(1) as 'invite' | 'revoke' | 'kick',
          nickname,
        );

        await loadMembers();

        return result.message;
      }

      case '/help':
        return (
          'Available commands: ' +
          '/join name [private], /list, ' +
          '/invite nickname, /revoke nickname, ' +
          '/kick nickname, /cancel, /quit, /help.'
        );

      default:
        throw new Error(`Unknown command ${command}. Type /help.`);
    }
  }

  // Vycistenie po odhlaseni
  function reset() {
    disconnectSocket();
    lastTyping = null;

    activeChannelId.value = null;
    channels.value = [];
    members.value = [];
    messagesByChannel.value = {};
    hasMoreByChannel.value = {};
    typingByChannel.value = {};
  }

  return {
    channels,
    activeChannelId,
    activeChannel,
    activeMessages,
    activeHasMore,
    activeTyping,
    members,
    start,
    loadChannels,
    loadMembers,
    selectChannel,
    loadOlder,
    send,
    sendTyping,
    createChannel,
    runCommand,
    getPublicChannels,
    reset,
  };
});

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useMessagesStore, import.meta.hot));
}
