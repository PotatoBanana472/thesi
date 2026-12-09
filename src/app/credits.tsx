import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { colors, space } from '../theme.ts';
import { Card, Header, T } from '../ui/index.tsx';

// Beta testers who sent feedback. Add names here.
const FOUNDING_TESTERS: string[] = [];

export default function CreditsScreen() {
  return (
    <View style={{ flex: 1 }}>
      <Header onBack={() => router.back()} title="Credits" />
      <ScrollView contentContainerStyle={{ gap: space(2), paddingBottom: space(3) }}>
        <Card>
          <T bold>Founding testers</T>
          {FOUNDING_TESTERS.length === 0
            ? <T size="sm" color={colors.textMuted}>Send feedback from the Menu to get your name here.</T>
            : FOUNDING_TESTERS.map((n) => <T key={n}>{n}</T>)}
        </Card>
        <View style={{ paddingHorizontal: space(2) }}>
          <T size="sm" color={colors.textMuted}>Built by Pascal Souksavat</T>
        </View>
      </ScrollView>
    </View>
  );
}
