import { FlatList, View } from 'react-native';
import { router } from 'expo-router';
import { useNow } from '../hooks/useNow.ts';
import { useMySpots, useSession } from '../queries.ts';
import { space, useScheme } from '../theme.ts';
import { Blank, Button, Header, SpotRow, StateView, T } from '../ui/index.tsx';

export default function YourSpotsScreen() {
  useScheme();
  const now = useNow(60_000);
  const { userId, loading } = useSession();
  const mine = useMySpots(userId);
  const drivers = mine.data?.drivers ?? 0;

  return (
    <View style={{ flex: 1 }}>
      <Header onBack={() => router.back()} title="Your spots" />
      {!userId && !loading ? (
        <Blank title="See the spots you've posted" line="Sign in to see your spots and how many drivers have parked at them.">
          <Button label="Sign in" onPress={() => router.push('/sign-in')} />
        </Blank>
      ) : (
        <StateView loading={loading || mine.isLoading} error={mine.error} onRetry={mine.refetch}
          empty={mine.data?.spots.length === 0 && (
            <Blank title="No spots yet" line="Post a spot you know so others can find it.">
              <Button label="Post a spot" onPress={() => router.push('/post')} />
            </Blank>
          )}>
          <FlatList
            data={mine.data?.spots}
            keyExtractor={(sp) => String(sp.id)}
            contentContainerStyle={{ paddingVertical: space(1) }}
            ListHeaderComponent={drivers > 0 ? (
              <T type="title" style={{ paddingHorizontal: space(2), paddingTop: space(1), paddingBottom: space(2) }}>
                {drivers === 1 ? '1 driver has parked at your spots' : `${drivers} drivers have parked at your spots`}
              </T>
            ) : undefined}
            renderItem={({ item }) => (
              <SpotRow spot={item} now={now} onPress={() => router.push({ pathname: '/spot/[id]', params: { id: String(item.id) } })} />
            )}
          />
        </StateView>
      )}
    </View>
  );
}
