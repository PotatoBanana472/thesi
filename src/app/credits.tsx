import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { colors, space, useScheme } from '../theme.ts';
import { Card, Disclaimer, Header, OPEN_DATA_CREDIT, T } from '../ui/index.tsx';

// Beta testers who sent feedback AND wrote a name on the email's Credits line (opt-in). Add only those names.
const FOUNDING_TESTERS: string[] = [];

export default function CreditsScreen() {
  useScheme();
  return (
    <View style={{ flex: 1 }}>
      <Header onBack={() => router.back()} title="Credits" />
      <ScrollView contentContainerStyle={{ gap: space(1.5), paddingBottom: space(3) }}>
        <Card>
          <T bold>Founding testers</T>
          {FOUNDING_TESTERS.length === 0
            ? <T size="sm" color={colors.textMuted}>Want your name here? Add it to your feedback.</T>
            : FOUNDING_TESTERS.map((n) => <T key={n}>{n}</T>)}
        </Card>
        <View style={{ paddingHorizontal: space(2) }}>
          <Disclaimer text={OPEN_DATA_CREDIT} />
        </View>
      </ScrollView>
    </View>
  );
}
