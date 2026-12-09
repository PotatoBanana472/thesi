import 'expo-sqlite/localStorage/install';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw new Error('Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env');

export const supabase = createClient(url, key, {
  auth: {
    storage: localStorage, // expo-sqlite polyfill on native, the browser's own on web
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'pkce', // email links carry a one-time code only this device can redeem (src/authLink.ts)
  },
});

/** Throw a Supabase result's error, else return its data. */
export function must<R extends { data?: unknown; error: unknown }>(r: R): NonNullable<R & { error: null }>['data'] {
  if (r.error) throw r.error;
  return r.data;
}

// Refresh tokens only while the app is in the foreground (supabase-js docs).
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
