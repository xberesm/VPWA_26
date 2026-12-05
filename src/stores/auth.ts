import { defineStore, acceptHMRUpdate } from 'pinia';
import { computed, ref } from 'vue';

import type { User } from '@/api';

import {
  loginBackend,
  registerBackend,
  logoutBackend,
  getProfileBackend,
  type BackendUser,
  type RegisterData,
} from '@/api/authApi';

export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null);
  const token = ref<string | null>(null);

  const isLoggedIn = computed(() => user.value !== null);

  // Prevod pouzivatela z AdonisJS na format Quasaru
  function mapBackendUser(backendUser: BackendUser): User {
    if (!backendUser.nickname) {
      throw new Error('User has no nickname.');
    }

    return {
      id: backendUser.id,
      username: backendUser.nickname,
      email: backendUser.email,
      status: backendUser.status ?? 'online',
    };
  }

  // UC1 - Registracia
  async function registerOnServer(data: RegisterData) {
    const result = await registerBackend(data);

    user.value = mapBackendUser(result.user);
    token.value = result.token;
  }

  // UC1 - Prihlasenie
  async function loginOnServer(email: string, password: string) {
    const result = await loginBackend(email, password);

    user.value = mapBackendUser(result.user);
    token.value = result.token;
  }

  // Obnovenie relacie z ulozeneho tokenu
  async function restore(savedToken: string) {
    user.value = mapBackendUser(await getProfileBackend(savedToken));
    token.value = savedToken;
  }

  // UC1 - Odhlasenie a zneplatnenie tokenu
  async function logoutFromServer() {
    if (token.value) {
      await logoutBackend(token.value);
    }

    token.value = null;
    user.value = null;
  }

  return {
    user,
    token,
    isLoggedIn,
    registerOnServer,
    loginOnServer,
    restore,
    logoutFromServer,
  };
});

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useAuthStore, import.meta.hot));
}
