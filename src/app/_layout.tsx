import '../devClock.ts'; // dev-only fake clock, must run first
import { useEffect, useState } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { PublicSans_500Medium } from '@expo-google-fonts/public-sans/500Medium';
import { PublicSans_600SemiBold } from '@expo-google-fonts/public-sans/600SemiBold';
import { PublicSans_700Bold } from '@expo-google-fonts/public-sans/700Bold';
import { PublicSans_800ExtraBold } from '@expo-google-fonts/public-sans/800ExtraBold';
import { OverpassMono_600SemiBold } from '@expo-google-fonts/overpass-mono/600SemiBold';
import { AppState, Platform } from 'react-native';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuthLink } from '../features/actions.ts';
import { SessionProvider } from '../queries.ts';
import { setupNotifications, useNotificationTaps } from '../hooks/useNotifications.ts';
import { useReducedMotion } from '../hooks/motion.ts';
import { colors, scheme, useScheme } from '../theme.ts';
import { setClock24 } from '../rules.ts';
import 'expo-sqlite/localStorage/install';

setClock24(localStorage.getItem('clock') === '24');

setupNotifications();
// Keep the native splash up until fonts are in (no blank frame while the layout returns null). Not awaited, per the docs.
SplashScreen.preventAutoHideAsync();
// Back from the background = window focus: stale queries refetch, and refetchInterval pauses while backgrounded.
// ponytail: no onlineManager (needs expo-network or netinfo); add it with one of those if offline refetch matters.
focusManager.setEventListener((setFocused) => {
  const sub = AppState.addEventListener('change', (s) => { if (Platform.OS !== 'web') setFocused(s === 'active'); });
  return () => sub.remove();
});

// Android takes the screen under a plain modal away as the slide starts, which left the map grey. transparentModal keeps it.
const modal = { presentation: Platform.OS === 'android' ? 'transparentModal' : 'modal', animation: 'slide_from_bottom' } as const;

export default function RootLayout() {
  useScheme();
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } }));
  useNotificationTaps();
  useAuthLink();
  // Keys must match theme.ts `family`. On a load error, render anyway with the system font.
  const [loaded, fontError] = useFonts({ PublicSans_500Medium, PublicSans_600SemiBold, PublicSans_700Bold, PublicSans_800ExtraBold, OverpassMono_600SemiBold });
  const ready = loaded || !!fontError;
  useEffect(() => { if (ready) SplashScreen.hide(); }, [ready]);
  const reduce = useReducedMotion();
  if (!ready) return null;
  return (
    <QueryClientProvider client={client}>
      <SessionProvider>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, animation: reduce ? 'fade' : 'ios_from_right', contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="post" options={modal} />
        <Stack.Screen name="posted" options={{ presentation: 'modal', animation: 'fade' }} />
        <Stack.Screen name="helped" options={{ presentation: 'modal', animation: 'fade' }} />
        <Stack.Screen name="sign-in" options={modal} />
        <Stack.Screen name="report" options={modal} />
      </Stack>
      </SessionProvider>
    </QueryClientProvider>
  );
}
