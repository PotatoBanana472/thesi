import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { colors, radius, space, useScheme } from '../theme.ts';
import { Card, Disclaimer, ErrorText, Header, OPEN_DATA_CREDIT, T } from '../ui/index.tsx';

// Beta testers who sent feedback AND wrote a name on the email's Credits line (opt-in). Add only those names.
const FOUNDING_TESTERS: string[] = [];

// Official pages behind the app's government information. Also listed in the Play description, which must link them; keep both in step.
const SOURCES: { publisher: string; links: [label: string, url: string][] }[] = [
  { publisher: 'City of Melbourne', links: [
    ['Parking signs', 'https://data.melbourne.vic.gov.au/explore/dataset/sign-plates-located-in-each-parking-zone/'],
    ['Parking bays', 'https://data.melbourne.vic.gov.au/explore/dataset/on-street-parking-bays/'],
    ['Parking sensors', 'https://data.melbourne.vic.gov.au/explore/dataset/on-street-parking-bay-sensors/'],
    ['Car parks', 'https://data.melbourne.vic.gov.au/explore/dataset/off-street-car-parks-with-capacity-and-type/'],
    ['Meter fees', 'https://www.melbourne.vic.gov.au/kerbside-parking-and-fees'],
  ] },
  { publisher: 'Brisbane City Council', links: [
    ['Parking signs', 'https://data.brisbane.qld.gov.au/explore/dataset/parking-sign-locations/'],
  ] },
  { publisher: 'City of Gold Coast', links: [
    ['Parking bays', 'https://data-goldcoast.opendata.arcgis.com/datasets/ec4cb6b6ea2a4b4d99905b029d38cade_0'],
  ] },
  { publisher: 'Public holidays (state governments)', links: [
    ['Victoria', 'https://business.vic.gov.au/business-information/public-holidays'],
    ['Queensland', 'https://www.qld.gov.au/recreation/travel/holidays/public'],
  ] },
];

export default function CreditsScreen() {
  useScheme();
  const [error, setError] = useState<string | null>(null);

  function open(url: string) {
    setError(null);
    Linking.openURL(url).catch(() => setError("Couldn't open that page. Check you have a web browser."));
  }

  return (
    <View style={{ flex: 1 }}>
      <Header onBack={() => router.back()} title="Sources & credits" />
      <ScrollView contentContainerStyle={{ gap: space(1.5), paddingBottom: space(3) }}>
        <Card>
          <T bold>Data sources</T>
          <T>{"ParkTill is independent. It doesn't represent any council or government."}</T>
          {error && <ErrorText>{error}</ErrorText>}
          <View style={s.groups}>
            {SOURCES.map(({ publisher, links }) => (
              // One-link publishers sit side by side; the rest take the full width.
              // Bottom-aligned so the two links stay level if one publisher name wraps.
              <View key={publisher} style={links.length === 1 ? s.single : s.full}>
                <T type="label" color={colors.textMuted}>{publisher}</T>
                <View style={s.links}>
                  {links.map(([label, url]) => (
                    <Pressable key={url} accessibilityRole="link" accessibilityLabel={`${publisher}: ${label}`} onPress={() => open(url)}
                      style={({ pressed }) => [s.link, links.length > 1 ? s.half : s.full, pressed && { backgroundColor: colors.pressed }]}>
                      <T color={colors.accentInk} style={s.underline}>{label}</T>
                    </Pressable>
                  ))}
                </View>
              </View>
            ))}
          </View>
        </Card>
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

const s = StyleSheet.create({
  groups: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space(1) },
  full: { width: '100%' },
  half: { width: '50%' },
  single: { width: '50%', justifyContent: 'space-between' },
  // Padding gives the pressed tint room; the matching negative margin keeps the text aligned with the publisher name.
  links: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -space(0.5) },
  link: { minHeight: 48, justifyContent: 'center', paddingHorizontal: space(0.5), borderRadius: radius.control },
  underline: { textDecorationLine: 'underline' },
});
