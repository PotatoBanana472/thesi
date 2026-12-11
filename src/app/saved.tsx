import { FlatList, View } from 'react-native';
import { router } from 'expo-router';
import { useNow } from '../hooks/useNow.ts';
import { useSavedSpots, useSession } from '../queries.ts';
import { colors, space } from '../theme.ts';
import { Button, Header, SpotRow, StateView, T } from '../ui/index.tsx';

export default function SavedScreen() {
  const now = useNow(60_000);
  const { userId, loading } = useSession();
  const saved = useSavedSpots(userId);

  return (
    <View style={{ flex: 1 }}>
      <Header onBack={() => router.back()} title="Saved" />
      {!userId && !loading ? (
        <View style={{ padding: space(2), gap: space(2) }}>
          <T color={colors.textMuted}>Sign in to save spots you use often.</T>
          <Button label="Sign in" onPress={() => router.push({ pathname: '/sign-in', params: { why: 'save' } })} />
        </View>
      ) : (
        <StateView loading={loading || saved.isLoading} error={saved.error} onRetry={saved.refetch}
          empty={saved.data?.length === 0 && 'No saved spots yet. Tap Save on a spot to keep it here.'}>
          <FlatList
            data={saved.data}
            keyExtractor={(sp) => String(sp.id)}
            contentContainerStyle={{ paddingVertical: space(1) }}
            renderItem={({ item }) => (
              <SpotRow spot={item} now={now} onPress={() => router.push({ pathname: '/spot/[id]', params: { id: String(item.id) } })} />
            )}
          />
        </StateView>
      )}
    </View>
  );
}
