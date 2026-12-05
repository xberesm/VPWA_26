import { defineRouter } from '#q-app';
import {
  createMemoryHistory,
  createRouter,
  createWebHashHistory,
  createWebHistory,
} from 'vue-router';

import routes from './routes';
import { useAuthStore } from '@/stores/auth';

const TOKEN_KEY = 'vpwa_auth_token';

export default defineRouter(() => {
  const createHistory = import.meta.env.QUASAR_SERVER
    ? createMemoryHistory
    : import.meta.env.QUASAR_VUE_ROUTER_MODE === 'history'
      ? createWebHistory
      : createWebHashHistory;

  const Router = createRouter({
    scrollBehavior: () => ({
      left: 0,
      top: 0,
    }),
    routes,
    history: createHistory(import.meta.env.QUASAR_VUE_ROUTER_BASE),
  });

  // Obnovenie relacie staci skusit
  // iba pri prvom nacitani aplikacie.
  let sessionChecked = false;

  Router.beforeEach(async (to) => {
    const auth = useAuthStore();

    if (!sessionChecked) {
      sessionChecked = true;

      const savedToken =
        typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(TOKEN_KEY) : null;

      if (savedToken && !auth.isLoggedIn) {
        try {
          // Backend musi potvrdit platnost tokenu
          await auth.restore(savedToken);
        } catch {
          auth.token = null;
          auth.user = null;

          sessionStorage.removeItem(TOKEN_KEY);
        }
      }
    }

    // Pri uspesnom prihlaseni ulozime token.
    // Pri odhlaseni ho odstranime.
    if (auth.isLoggedIn && auth.token) {
      sessionStorage.setItem(TOKEN_KEY, auth.token);
    } else {
      sessionStorage.removeItem(TOKEN_KEY);
    }

    const publicPages = ['/login', '/register'];

    if (!auth.isLoggedIn && !publicPages.includes(to.path)) {
      return '/login';
    }

    if (auth.isLoggedIn && publicPages.includes(to.path)) {
      return '/';
    }

    return true;
  });

  return Router;
});
