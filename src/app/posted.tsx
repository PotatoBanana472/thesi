// Shown once after posting: the sign stamps in, the kerb gets painted, then where you stand. Actions work at once.
import { useEffect } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { haptic } from '../haptics.ts';
import { progressLine } from '../milestones.ts';
import { useMyStats, useSession } from '../queries.ts';
import { colors, space, useScheme } from '../theme.ts';
import { Button, Footer, Header, KerbSign, MilestoneBays, SpotName, T } from '../ui/index.tsx';

export default function PostedScreen() {
  useScheme();
  const { id, label = '', first } = useLocalSearchParams<{ id: string; label?: string; first?: string }>();
  const { userId } = useSession();
  const stats = useMyStats(userId);
  // Only a count fetched since this screen opened: a cached one is from before this post.
  const reports = stats.isFetchedAfterMount && !stats.isError ? stats.data?.reports : undefined;
  const firstLine = first ? 'First spot logged around here' : null;

  useEffect(() => {
    haptic.success();
    AccessibilityInfo.announceForAccessibility(['Spot posted', label, firstLine].filter(Boolean).join('. '));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={{ flex: 1 }}>
      <Header onBack={() => router.back()} close title="Spot posted" />
      <ScrollView contentContainerStyle={s.body}>
        <KerbSign big />
        <SpotName label={label} big style={s.name} />
        {firstLine ? <T size="lg" bold color={colors.accentInk} style={s.center}>{firstLine}</T>
          : <T color={colors.textMuted} style={s.center}>{"It's on the map for other drivers."}</T>}
        {/* Height held so nothing jumps when the count arrives. */}
        <View style={s.progress}>
          {!!reports && (
            <>
              <T bold style={s.center}>{progressLine(reports)}</T>
              <MilestoneBays reports={reports} />
            </>
          )}
        </View>
      </ScrollView>
      <Footer>
        <Button kind="secondary" label="Log another" onPress={() => router.replace('/post')} />
        <Button label="See the spot" onPress={() => router.replace({ pathname: '/spot/[id]', params: { id } })} />
      </Footer>
    </View>
  );
}

const s = StyleSheet.create({
  body: { flexGrow: 1, justifyContent: 'center', gap: space(2), paddingHorizontal: space(3), paddingVertical: space(2) },
  name: { alignItems: 'center' },
  center: { textAlign: 'center' },
  progress: { minHeight: 80, gap: space(1) },
});
