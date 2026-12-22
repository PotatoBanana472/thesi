// Proof of parking: past logged parks with what the app said then, the signs on file and an optional sign photo.
import { Alert, FlatList, Share, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { errorText, takePhoto } from '../features/actions.ts';
import { deleteProof, proofText, setProofPhoto, useParkLog, type Proof } from '../parkLog.ts';
import { formatRule } from '../rules.ts';
import { colors, radius, space, themed, useScheme } from '../theme.ts';
import { Button, Card, Header, T } from '../ui/index.tsx';

export default function ProofScreen() {
  useScheme();
  const log = useParkLog();
  return (
    <View style={{ flex: 1 }}>
      <Header onBack={() => router.back()} title="Proof of parking" />
      <FlatList
        data={log}
        keyExtractor={(p) => p.at}
        contentContainerStyle={{ paddingVertical: space(2), gap: space(1.5) }}
        ListHeaderComponent={<T size="sm" color={colors.textMuted} style={{ marginHorizontal: space(2) }}>Each park you log is kept here, on this phone only, with what Thesi said at the time. Add a photo of the sign to back it up if you get a fine.</T>}
        ListEmptyComponent={<T color={colors.textMuted} style={{ margin: space(2) }}>No parks logged yet. Tap Log my park on a spot and it shows up here.</T>}
        renderItem={({ item }) => <Entry p={item} />}
      />
    </View>
  );
}

function Entry({ p }: { p: Proof }) {
  const when = new Date(p.at).toLocaleString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  async function photo() {
    try { const uri = await takePhoto(); if (uri) await setProofPhoto(p.at, uri); } catch (e) { Alert.alert(errorText(e)); }
  }
  return (
    <Card style={{ gap: space(1) }}>
      <T size="sm" mono color={colors.textMuted}>{when}</T>
      <T size="lg" bold>{p.label}</T>
      <T>{`Thesi said: ${p.answer}`}</T>
      {p.rules.length > 0 && <T size="sm" color={colors.textMuted}>{`Signs on file: ${p.rules.map(formatRule).join('; ')}`}</T>}
      {p.photo && <Image source={{ uri: p.photo }} style={s.photo} contentFit="cover" accessibilityLabel="Your photo of the sign" />}
      <View style={s.row}>
        <Button small kind="secondary" label={p.photo ? 'Retake sign photo' : 'Add sign photo'} onPress={photo} />
        <Button small kind="secondary" label="Share" onPress={() => Share.share({ message: proofText(p) })} />
        <Button small kind="destructive" label="Delete" style={s.delete} onPress={() => Alert.alert('Delete this record?', undefined, [
          { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => deleteProof(p.at) }])} />
      </View>
    </Card>
  );
}

const s = themed(() => StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space(1) },
  delete: { marginLeft: 'auto' }, // away from Share, so a thumb doesn't hit it by accident
  photo: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.control, backgroundColor: colors.sunken },
}));
