import { useState } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Nunito_400Regular } from '@expo-google-fonts/nunito/400Regular';
import { Nunito_700Bold } from '@expo-google-fonts/nunito/700Bold';
import { Nunito_900Black } from '@expo-google-fonts/nunito/900Black';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuthLink } from '../features/actions.ts';
import { setupNotifications, useNotificationTaps } from '../hooks/useNotifications.ts';
import { colors, scheme } from '../theme.ts';

setupNotifications();

const modal = { presentation: 'modal' } as const;

export default function RootLayout() {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } }));
  useNotificationTaps();
  useAuthLink();
  // Keys must match theme.ts `family`. On a load error, render anyway with the system font.
  const [loaded, fontError] = useFonts({ Nunito_400Regular, Nunito_700Bold, Nunito_900Black });
  if (!loaded && !fontError) return null;
  return (
    <QueryClientProvider client={client}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="post" options={modal} />
        <Stack.Screen name="sign-in" options={modal} />
        <Stack.Screen name="report" options={modal} />
      </Stack>
    </QueryClientProvider>
  );
}
