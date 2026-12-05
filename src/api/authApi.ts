import { request, type UserStatus } from '@/api';

// Pouzivatel, ktoreho vracia AdonisJS
export interface BackendUser {
  id: number;
  firstName: string | null;
  lastName: string | null;
  nickname: string | null;
  fullName: string | null;
  email: string;
  status: UserStatus;
}

interface AuthResponse {
  data: {
    user: BackendUser;
    token: string;
  };
}

// Udaje registracneho formulara
export interface RegisterData {
  firstName: string;
  lastName: string;
  nickname: string;
  email: string;
  password: string;
  passwordConfirmation: string;
}

// Registracia
export async function registerBackend(data: RegisterData) {
  return (await request<AuthResponse>('/auth/signup', 'POST', null, data)).data;
}

// Prihlasenie
export async function loginBackend(email: string, password: string) {
  return (await request<AuthResponse>('/auth/login', 'POST', null, { email, password })).data;
}

// Profil prihlaseneho pouzivatela (overenie ulozeneho tokenu)
export async function getProfileBackend(token: string) {
  return (await request<{ data: BackendUser }>('/account/profile', 'GET', token)).data;
}

// Odhlasenie - zneplatnenie tokenu
export async function logoutBackend(token: string) {
  await request('/account/logout', 'POST', token);
}
