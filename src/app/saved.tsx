import { FlatList, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useNow } from '../hooks/useNow.ts';
import { useSavedSpots, useSession } from '../queries.ts';
import { evaluate, verdictText } from '../rules.ts';
import { colors, space } from '../theme.ts';
import { Button, Card, Header, SignGlyph, StateView, T } from '../ui/index.tsx';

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
          <Button label="Sign in" onPress={() => router.push('/sign-in')} />
        </View>
      ) : (
        <StateView loading={loading || saved.isLoading} error={saved.error} onRetry={saved.refetch}
          empty={saved.data?.length === 0 && 'No saved spots yet. Tap Save on a spot to keep it here.'}>
          <FlatList
            data={saved.data}
            keyExtractor={(sp) => String(sp.id)}
            contentContainerStyle={{ gap: space(1), paddingVertical: space(1) }}
            renderItem={({ item }) => {
              const v = evaluate(item.rules, now);
              const glyph = v.canPark ? v.limitedBy ?? item.rules[0] : item.rules.find((r) => r.type === v.because);
              return (
                <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/spot/[id]', params: { id: String(item.id) } })}>
                  <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space(1.5) }}>
                    {glyph && <SignGlyph rule={glyph} />}
                    <View style={{ flex: 1 }}>
                      <T bold numberOfLines={1}>{item.label}</T>
                      <T size="sm" color={v.canPark ? colors.accentInk : colors.signNo}>{verdictText(v, now).head}</T>
                    </View>
                  </Card>
                </Pressable>
              );
            }}
          />
        </StateView>
      )}
    </View>
  );
}
