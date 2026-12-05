import { defineStore, acceptHMRUpdate } from 'pinia';
import { ref } from 'vue';
import { AppVisibility } from 'quasar';

import type { Message, UserStatus } from '@/api';
import { getSocket } from '@/api/socket';
import { useAuthStore } from '@/stores/auth';
import { useMessagesStore } from '@/stores/messages';

type NotificationEntry = {
  id: number;
  sender: string;
  channelName: string;
  text: string;
};

const mentionsKey = (userId: number) => `vpwa-only-mentions-${userId}`;

export const usePresenceStore = defineStore('presence', () => {
  const auth = useAuthStore();

  const status = ref<UserStatus>('online');
  const onlyMentions = ref(false);
  const notificationHistory = ref<NotificationEntry[]>([]);
  const unread = ref(0);
  const permission = ref<NotificationPermission | 'unsupported'>('unsupported');

  function refreshPermission() {
    permission.value =
      typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
  }

  // Nastavenia prihlaseneho pouzivatela
  function loadUser() {
    if (!auth.user) return;

    status.value = auth.user.status;
    onlyMentions.value = localStorage.getItem(mentionsKey(auth.user.id)) === 'true';
    notificationHistory.value = [];
    unread.value = 0;
    refreshPermission();
  }

  function setOnlyMentions(value: boolean) {
    onlyMentions.value = value;

    if (auth.user) localStorage.setItem(mentionsKey(auth.user.id), String(value));
  }

  async function requestPermission() {
    if (typeof Notification !== 'undefined') {
      permission.value = await Notification.requestPermission();
    }
  }

  function markRead() {
    unread.value = 0;
  }

  // UC8 - notifikacia o novej sprave
  function notify(channelName: string, message: Message) {
    const me = auth.user;

    if (!me || message.author === me.username) return;

    // Iba ak aplikacia nie je viditelna a pouzivatel nema DND
    if (status.value !== 'online' || AppVisibility.appVisible) return;

    if (onlyMentions.value && !message.mentionedUserIds.includes(me.id)) return;

    notificationHistory.value = [
      { id: message.id, sender: message.author, channelName, text: message.text },
      ...notificationHistory.value,
    ].slice(0, 20);
    unread.value += 1;

    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(`${message.author} · #${channelName}`, {
        body: message.text.slice(0, 100),
      });
    }
  }

  // UC9 - zmena stavu, po navrate do online sa kanaly aktualizuju
  async function changeStatus(nextStatus: UserStatus) {
    const socket = getSocket();

    if (!socket?.connected) {
      throw new Error('Not connected to the server.');
    }

    const ok = await socket.timeout(5000).emitWithAck('status', nextStatus);

    if (!ok) {
      throw new Error('Status could not be changed.');
    }

    const wasOffline = status.value === 'offline';
    status.value = nextStatus;
    if (auth.user) auth.user.status = nextStatus;

    if (wasOffline && nextStatus !== 'offline') {
      await useMessagesStore().loadChannels();
    }
  }

  function clearSession() {
    status.value = 'online';
    onlyMentions.value = false;
    notificationHistory.value = [];
    unread.value = 0;
  }

  return {
    status,
    onlyMentions,
    notificationHistory,
    unread,
    permission,
    loadUser,
    setOnlyMentions,
    requestPermission,
    markRead,
    notify,
    changeStatus,
    clearSession,
  };
});

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(usePresenceStore, import.meta.hot));
}
