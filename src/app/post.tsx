// Post a spot: sign photo, pin, label, bays, the sign's rules.
import { useEffect, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { errorText, takePhoto, uploadSignPhoto } from '../features/actions.ts';
import { Map, type LatLng } from '../features/Map.tsx';
import { NEW_RULE, RuleEditor } from '../features/RuleEditor.tsx';
import { useLocation } from '../hooks/useLocation.ts';
import { useCreateSpot, useSession } from '../queries.ts';
import type { Rule } from '../rules.ts';
import { colors, font, radius, space } from '../theme.ts';
import { Button, Card, Header, IconButton, RuleRow, T } from '../ui/index.tsx';

const MAX_RULES = 10;

export default function PostScreen() {
  const insets = useSafeAreaInsets();
  const { userId } = useSession();
  const { locate } = useLocation();
  const create = useCreateSpot();
  const [photo, setPhoto] = useState<string | null>(null);
  const [pin, setPin] = useState<LatLng | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [label, setLabel] = useState('');
  const [bays, setBays] = useState(4);
  const [rules, setRules] = useState<Rule[]>([]);
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { locate().then((c) => setPin((p) => p ?? (c && { lat: c.lat, lng: c.lng }))); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pins = pin ? [{ id: 'new', ...pin, label: 'Here', color: colors.accent, textColor: colors.onAccent }] : [];

  if (mapOpen && pin) {
    return (
      <View style={{ flex: 1 }}>
        <Header onBack={() => setMapOpen(false)} title="Tap where the spot is" />
        <Map center={pin} zoom={18} pins={pins} showUser onPress={setPin} />
        <View style={{ padding: space(2), paddingBottom: insets.bottom + space(2) }}>
          <Button label="Done" onPress={() => setMapOpen(false)} />
        </View>
      </View>
    );
  }

  async function post() {
    const name = label.trim();
    if (!userId) return router.push('/sign-in');
    if (!pin) return setError('Waiting for your location. Turn it on to place the pin.');
    if (name.length < 3 || name.length > 120) return setError('Give the spot a name of 3 to 120 characters.');
    if (!rules.length) return setError('Add at least one rule from the sign.');
    setError(null);
    setBusy(true);
    try {
      const path = photo ? await uploadSignPhoto(photo, userId) : null;
      const id = await create.mutateAsync({ label: name, lat: pin.lat, lng: pin.lng, approxBays: bays, signPhotoPath: path, rules });
      router.replace({ pathname: '/spot/[id]', params: { id: String(id) } });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function pickPhoto() {
    try { const uri = await takePhoto(); if (uri) setPhoto(uri); } catch (e) { setError(errorText(e)); }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header onBack={() => router.back()} close title="Post a spot" />
      <ScrollView contentContainerStyle={{ gap: space(2), paddingBottom: space(3) }} keyboardShouldPersistTaps="handled">
        <View style={s.tiles}>
          <Pressable accessibilityRole="button" accessibilityLabel={photo ? 'Retake sign photo' : 'Photograph the sign'}
            onPress={pickPhoto} style={s.tile}>
            {photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} /> : <T color={colors.textMuted}>Sign photo</T>}
          </Pressable>
          <View style={s.tile}>
            {pin
              ? <Map key={`${pin.lat},${pin.lng}`} center={pin} zoom={17} pins={pins} style={StyleSheet.absoluteFill} />
              : <T color={colors.textMuted}>Locating…</T>}
            <Pressable accessibilityRole="button" disabled={!pin} onPress={() => setMapOpen(true)} style={s.movePin}>
              <T size="sm" bold>Move pin</T>
            </Pressable>
          </View>
        </View>

        <Card>
          <T bold>Name</T>
          <TextInput value={label} onChangeText={setLabel} maxLength={120} placeholder="e.g. Rathdowne St, east side, near Faraday"
            placeholderTextColor={colors.textMuted} accessibilityLabel="Spot name" style={s.input} />
          <View style={s.between}>
            <T bold>Bays (about)</T>
            <View style={s.stepper}>
              <IconButton glyph="−" label="Fewer bays" onPress={() => setBays((b) => Math.max(1, b - 1))} />
              <T size="lg" bold>{String(bays)}</T>
              <IconButton glyph="+" label="More bays" onPress={() => setBays((b) => Math.min(50, b + 1))} />
            </View>
          </View>
        </Card>

        <Card>
          <T bold>Rules on the sign</T>
          {rules.map((r, i) => editing === i ? (
            <RuleEditor key={i} initial={r} onCancel={() => setEditing(null)}
              onDelete={() => { setRules(rules.filter((_, j) => j !== i)); setEditing(null); }}
              onDone={(nr) => { setRules(rules.map((x, j) => (j === i ? nr : x))); setEditing(null); }} />
          ) : (
            <View key={i} style={s.between}>
              <View style={{ flex: 1 }}><RuleRow rule={r} /></View>
              <Pressable accessibilityRole="button" accessibilityLabel="Edit rule" hitSlop={8} onPress={() => setEditing(i)} style={s.edit}>
                <T size="sm" bold color={colors.accent}>Edit</T>
              </Pressable>
            </View>
          ))}
          {editing === 'new' ? (
            <RuleEditor initial={NEW_RULE} onCancel={() => setEditing(null)}
              onDone={(nr) => { setRules([...rules, nr]); setEditing(null); }} />
          ) : rules.length < MAX_RULES && editing === null && (
            <Button kind="secondary" label="+ Add a rule" onPress={() => setEditing('new')} />
          )}
        </Card>
      </ScrollView>

      <View style={[s.bar, { paddingBottom: insets.bottom + space(1) }]}>
        {error && <T size="sm" color={colors.signNo}>{error}</T>}
        <Button label="Post" onPress={post} loading={busy} disabled={editing !== null} />
        <T size="sm" color={colors.textMuted} style={{ textAlign: 'center' }}>Others will see this. Copy the sign exactly.</T>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  tiles: { flexDirection: 'row', gap: space(1), paddingHorizontal: space(2), paddingTop: space(1) },
  tile: {
    flex: 1, height: 136, borderRadius: radius.card, backgroundColor: colors.sunken, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  movePin: {
    position: 'absolute', bottom: space(1), minHeight: 44, paddingHorizontal: space(2), borderRadius: 22,
    backgroundColor: colors.surface, justifyContent: 'center',
  },
  input: {
    minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: radius.control, paddingHorizontal: space(1.5),
    fontSize: font.md, color: colors.text,
  },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space(1) },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space(1) },
  edit: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  bar: { paddingHorizontal: space(2), paddingTop: space(1), gap: space(1), backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line },
});
