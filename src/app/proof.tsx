// Proof of parking: every logged park, and what the app and the sign said then. For challenging a fine. This phone only.
import { useEffect, useState } from 'react';
import { Alert, Animated, BackHandler, FlatList, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { errorText, takePhoto } from '../features/actions.ts';
import { splitLabel } from '../geo.ts';
import { useSwapFade } from '../hooks/motion.ts';
import { deleteProof, proofText, setProofPhoto, useParkLog, type Proof } from '../parkLog.ts';
import { evaluate, formatUntil, regionAt } from '../rules.ts';
import { colors, radius, rule, space, themed, useScheme } from '../theme.ts';
import { Blank, Button, Card, Footer, Header, ICONS, RuleRow, T, verdictInk } from '../ui/index.tsx';

const when = (p: Proof) => { const d = new Date(p.at); return `${d.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '')}, ${formatUntil(d, d)}`; };
// Stored as "Until 3:40pm. 2h • 2-hour limit"; older parks used " • " throughout.
const said = (p: Proof) => { const [, head, sub] = /^(.*?)(?:\. | • )(.*)$/.exec(p.answer) ?? [null, p.answer, '']; return { head, sub }; };

export default function ProofScreen() {
  useScheme();
  const log = useParkLog();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const p = log.find((x) => x.at === openAt);
  const fade = useSwapFade(!p);
  if (p) return <Animated.View style={{ flex: 1, opacity: fade }}><Detail p={p} onBack={() => setOpenAt(null)} /></Animated.View>;
  return (
    <Animated.View style={{ flex: 1, opacity: fade }}>
      <Header onBack={() => router.back()} title="Proof of parking" />
      {log.length === 0 ? (
        <Blank title="No parks logged yet" line="Parks you log are kept here, on this phone only.">
          <Button label="Find a spot" onPress={() => router.dismissTo('/')} />
        </Blank>
      ) : <FlatList
        data={log}
        keyExtractor={(x) => x.at}
        contentContainerStyle={{ paddingTop: space(0.5), paddingBottom: space(3), gap: space(1) }}
        ListHeaderComponent={<T size="sm" color={colors.textMuted} style={{ marginHorizontal: space(2) }}>On this phone only</T>}
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" onPress={() => setOpenAt(item.at)}>
            <Card style={s.entry}>
              <View style={s.thumb}>
                {item.photo ? <Image source={{ uri: item.photo }} style={StyleSheet.absoluteFill} contentFit="cover" />
                  : <SymbolView name={ICONS.camera} size={24} tintColor={colors.textMuted} />}
              </View>
              <View style={{ flex: 1 }}>
                <T bold>{splitLabel(item.label).title}</T>
                <T size="sm" color={colors.textMuted}>{when(item)}</T>
                <T size="sm" bold>{said(item).head}</T>
              </View>
              <SymbolView name={ICONS.chevron} size={20} tintColor={colors.textMuted} />
            </Card>
          </Pressable>
        )}
      />}
    </Animated.View>
  );
}

function Detail({ p, onBack }: { p: Proof; onBack: () => void }) {
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onBack(); return true; });
    return () => sub.remove();
  }, [onBack]);
  const v = verdictInk(evaluate(p.rules, new Date(p.at), regionAt(p)).canPark);
  const { title, sub: cross } = splitLabel(p.label);
  const { head, sub } = said(p);
  async function photo() {
    try { const uri = await takePhoto(); if (uri) await setProofPhoto(p.at, uri); } catch (e) { Alert.alert(errorText(e)); }
  }
  return (
    <View style={{ flex: 1 }}>
      <Header onBack={onBack} title={title} />
      <ScrollView contentContainerStyle={{ gap: space(1.5), paddingHorizontal: space(2), paddingTop: space(0.5), paddingBottom: space(1) }}>
        <View>
          {cross && <T size="sm" color={colors.textMuted}>{cross}</T>}
          <T size="sm" mono color={colors.textMuted}>{when(p)}</T>
        </View>
        <View style={[s.plate, { backgroundColor: v.bg, borderColor: v.edge }]}>
          <T size="sm" bold color={v.muted}>ParkTill said</T>
          <T size="xl" heavy color={v.ink}>{head}</T>
          {!!sub && <T size="sm" color={v.ink}>{sub}</T>}
        </View>
        {p.rules.length > 0 && (
          <View style={{ gap: space(1) }}>
            <T bold>Signs on file</T>
            {p.rules.map((r, i) => <RuleRow key={i} rule={r} />)}
          </View>
        )}
        {p.photo && <Image source={{ uri: p.photo }} style={s.photo} contentFit="cover" accessibilityLabel="Your photo of the sign" />}
      </ScrollView>
      <Footer>
        <View style={{ flexDirection: 'row', gap: space(1) }}>
          <Button kind="secondary" label={p.photo ? 'Retake sign photo' : 'Add sign photo'} onPress={photo} style={{ flex: 1 }} />
          <Button kind="secondary" label="Share" onPress={() => Share.share({ message: proofText(p) })} style={{ minWidth: 96 }} />
        </View>
        <Button kind="destructive" label="Delete" onPress={() => Alert.alert('Delete this record?', undefined, [
          { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { deleteProof(p.at); onBack(); } }])} />
      </Footer>
    </View>
  );
}

const s = themed(() => StyleSheet.create({
  entry: { flexDirection: 'row', alignItems: 'center', gap: space(1.5), paddingVertical: space(1) },
  thumb: { width: 52, height: 60, borderRadius: radius.thumb, overflow: 'hidden', backgroundColor: colors.sunken, alignItems: 'center', justifyContent: 'center' },
  plate: { padding: space(1.5), borderRadius: radius.plate, borderWidth: rule },
  photo: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.control, backgroundColor: colors.sunken },
}));
