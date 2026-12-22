import { FlatList, View } from 'react-native';
import { router } from 'expo-router';
import { useNow } from '../hooks/useNow.ts';
import { useSavedSpots, useSession } from '../queries.ts';
import { space, useScheme } from '../theme.ts';
import { Blank, Button, Header, SpotRow, StateView } from '../ui/index.tsx';

export default function SavedScreen() {
  useScheme();
  const now = useNow(60_000);
  const { userId, loading } = useSession();
  const saved = useSavedSpots(userId);

  return (
    <View style={{ flex: 1 }}>
      <Header onBack={() => router.back()} title="Saved" />
      {!userId && !loading ? (
        <Blank title="Keep your regular spots" line="Sign in to save spots you use often.">
          <Button label="Sign in" onPress={() => router.push({ pathname: '/sign-in', params: { why: 'save' } })} />
        </Blank>
      ) : (
        <StateView loading={loading || saved.isLoading} error={saved.error} onRetry={saved.refetch}
          empty={saved.data?.length === 0 && (
            <Blank title="No saved spots yet" line="Tap Save on a spot to keep it here.">
              <Button label="Find a spot" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
            </Blank>
          )}>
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
