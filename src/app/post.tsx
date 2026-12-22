// Post a spot: kerb or car park, sign photo, pin, label, roughly how many spaces, the sign's rules.
import { useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';
import { Alert, BackHandler, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { router, useIsFocused } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { SymbolView } from 'expo-symbols';
import { errorText, takePhoto, uploadSignPhoto } from '../features/actions.ts';
import { Map, MELBOURNE, type LatLng } from '../features/Map.tsx';
import { NEW_RULE, RuleEditor } from '../features/RuleEditor.tsx';
import { useLocation } from '../hooks/useLocation.ts';
import { bboxOf, distanceLabel, distanceM, stretch } from '../geo.ts';
import { haptic } from '../haptics.ts';
import { firstAround } from '../milestones.ts';
import { useCreateSpot, useSession, useSpots, type Bbox, type SpotCard, type SpotKind } from '../queries.ts';
import { formatRule, parsePrice, sortRules, type Rule } from '../rules.ts';
import { colors, PAINT, radius, rule, space, themed, useScheme } from '../theme.ts';
import { Button, Card, Chip, ErrorText, Footer, Header, IconButton, ICONS, Input, PayAppSelect, RuleRow, SpotName, T } from '../ui/index.tsx';

const MAX_RULES = 10;

export default function PostScreen() {
  useScheme();
  const { userId } = useSession();
  const { locate, error: locError } = useLocation();
  const create = useCreateSpot();
  const qc = useQueryClient();
  const [photo, setPhoto] = useState<string | null>(null);
  const [pin, setPin] = useState<LatLng | null>(null);
  const [guessed, setGuessed] = useState(false); // no location: pin starts in the CBD and must be moved
  const [mapOpen, setMapOpen] = useState(false);
  const [a, setA] = useState<LatLng | null>(null); // kerb stretch start and end taps
  const [b, setB] = useState<LatLng | null>(null);
  const [label, setLabel] = useState('');
  const [kind, setKind] = useState<SpotKind>('kerb');
  // Name starts as the nearest street to the pin; follows the pin until the driver types their own.
  const autoLabel = useRef('');
  useEffect(() => {
    if (!pin || guessed) return;
    let dead = false;
    Location.reverseGeocodeAsync({ latitude: pin.lat, longitude: pin.lng })
      .then(([a]) => {
        const street = a?.street;
        if (dead || !street) return;
        const prev = autoLabel.current;
        autoLabel.current = street;
        setLabel((cur) => (cur === '' || cur === prev ? street : cur));
      })
      .catch(() => {}); // offline: the driver types it
    return () => { dead = true; };
  }, [pin, guessed]);
  const [bays, setBays] = useState(4);
  // Car parks are counted in tens; a kerb stretch holds at most 50.
  const step = kind === 'car_park' ? 10 : 1;
  const maxBays = kind === 'car_park' ? 2000 : 50;
  const [rules, setRules] = useState<Rule[]>([]);
  const [price, setPrice] = useState(''); // dollars per hour, optional
  const [app, setApp] = useState(''); // '' = coins or card
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // The pin map only opens once pin is set, so nothing can beat this to it.
    locate().then((c) => {
      if (c) return setPin({ lat: c.lat, lng: c.lng });
      setPin(MELBOURNE);
      setGuessed(true);
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const placePin = (c: LatLng) => { setPin(c); setGuessed(false); setError(null); };

  // Nearby blocks usually share signs: offer the 3 closest spots' rules as a starting point.
  const nearby = useSpots(pin && !guessed ? bboxOf(pin, 0.004, 0.005) : null).data;
  const closest = pin && nearby
    ? nearby.map((sp) => ({ sp, m: distanceM(pin, sp) })).sort((a, b) => a.m - b.m).slice(0, 3)
    : [];

  // Kerb stretch: two taps (a, b). Only a valid stretch becomes a line; a car park is always a single pin.
  const st = a && b ? stretch(a, b) : null;
  const line = st?.ok ? st.kerb : undefined;
  const pins = pin ? [{ id: 'new', ...pin, label: 'HERE', plate: PAINT.yellow, text: PAINT.ink, kerb: PAINT.yellow, lines: line }] : [];
  const tap = (c: LatLng) => {
    if (kind !== 'kerb') return placePin(c);
    if (a && !b) {
      const t = stretch(a, c);
      setB(c);
      if (t.ok) { placePin(t.mid); setBays(t.bays); }
      return;
    }
    setA(c); setB(null); placePin(c);
  };
  const mapTitle = kind !== 'kerb' ? 'Tap where the spot is' : !a ? 'Tap where parking starts' : !b ? 'Tap where it ends'
    : st!.ok ? `${Math.round(st!.metres)} m. Tap to redo` : 'Needs 5 to 300 m. Tap again';

  // Leaving throws the form away: ask first once anything has been entered.
  const close = () => {
    const dirty = !!photo || !!a || kind !== 'kerb' || bays !== 4 || rules.length > 0 || editing !== null || !!price || !!app || label !== autoLabel.current;
    if (!dirty) return router.back();
    Alert.alert('Discard this spot?', "What you've entered will be lost.", [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => router.back() },
    ]);
  };
  const focused = useIsFocused(); // sign-in on top handles its own Back
  useEffect(() => {
    if (!focused) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (mapOpen) setMapOpen(false); else close(); return true; });
    return () => sub.remove();
  });

  if (mapOpen && pin) {
    return (
      <View style={{ flex: 1 }}>
        <Header onBack={() => setMapOpen(false)} title={mapTitle} />
        <Map center={pin} zoom={guessed ? 15 : kind === 'kerb' ? 19 : 18} pins={pins} showUser={!guessed} onPress={tap} />
        <Footer row={kind === 'kerb'}>
          {kind === 'kerb' && <Button kind="secondary" label="Just a pin" style={{ flex: 1 }} onPress={() => { setA(null); setB(null); setMapOpen(false); }} />}
          <Button label="Done" style={kind === 'kerb' ? { flex: 1 } : undefined} disabled={!!st && !st.ok} onPress={() => setMapOpen(false)} />
        </Footer>
      </View>
    );
  }

  async function post() {
    const name = label.trim();
    if (editing !== null) return setError('Finish the rule first: tap Done or Cancel.');
    if (!userId) return router.push({ pathname: '/sign-in', params: { why: 'post' } });
    if (!pin) return setError('Finding your location…');
    if (guessed) return setError('Move the pin to the spot first.');
    if (name.length < 3 || name.length > 120) return setError('Give the spot a name of 3 to 120 characters.');
    if (!rules.length) return setError('Add at least one rule from the sign.');
    const cents = price.trim() ? parsePrice(price) : null;
    if (price.trim() && cents === null) return setError('Enter the meter price in dollars per hour, up to $20.');
    setError(null);
    setBusy(true);
    try {
      const path = photo ? await uploadSignPhoto(photo, userId) : null;
      // Read before posting: afterwards the refetched pins include this spot.
      const first = firstAround(pin, qc.getQueriesData<SpotCard[]>({ queryKey: ['spots'] })
        .flatMap(([key, spots]) => (spots ? [{ bbox: key[1] as Bbox, spots }] : [])));
      const id = await create.mutateAsync({ label: name, lat: pin.lat, lng: pin.lng, approxBays: bays, signPhotoPath: path, rules, kind, cents, app, kerb: line });
      router.replace({ pathname: '/posted', params: { id: String(id), label: name, ...(first && { first: '1' }) } });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function pickPhoto(from: 'camera' | 'library' = 'camera') {
    try { const uri = await takePhoto(from); if (uri) setPhoto(uri); } catch (e) { setError(errorText(e)); }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <Header onBack={close} close title="Post a spot" />
      <ScrollView contentContainerStyle={{ gap: space(2), paddingBottom: space(1) }} keyboardShouldPersistTaps="handled">
        <View style={s.tiles}>
          <View style={s.tile}>
            <Pressable accessibilityRole="button" accessibilityLabel={photo ? 'Retake sign photo' : 'Photograph the sign'}
              onPress={() => pickPhoto()} style={s.photoHit}>
              {photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" /> : (
                <View style={{ alignItems: 'center' }}>
                  <SymbolView name={ICONS.camera} size={28} tintColor={colors.text} />
                  <T bold>Snap the sign</T>
                </View>
              )}
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Choose sign photo from gallery" hitSlop={4}
              onPress={() => pickPhoto('library')} style={[s.movePin, s.gallery]}>
              <T size="sm" bold>Gallery</T>
            </Pressable>
          </View>
          <View style={s.tile}>
            {pin
              ? <Map key={`${pin.lat},${pin.lng}`} center={pin} zoom={17} pins={pins} style={StyleSheet.absoluteFill} />
              : <T color={colors.textMuted}>Locating…</T>}
            {guessed && <View style={s.note}><T size="sm">{locError ?? 'Location is off.'} Move the pin to the spot.</T></View>}
            {pin && <Pressable accessibilityRole="button" hitSlop={4} onPress={() => setMapOpen(true)} style={s.movePin}>
              <T size="sm" bold>Move pin</T>
            </Pressable>}
          </View>
        </View>

        <Card>
          <View style={s.stepper}>
            <Chip label="Kerb" outline selected={kind === 'kerb'} onPress={() => { setKind('kerb'); setBays((b) => Math.min(50, b)); }} />
            <Chip label="Car park" outline selected={kind === 'car_park'} onPress={() => { setKind('car_park'); setA(null); setB(null); setBays((b) => Math.max(b, 20)); }} />
          </View>
          <Input value={label} onChangeText={setLabel} maxLength={120} placeholder={kind === 'car_park' ? 'e.g. Box Hill station car park' : 'e.g. Rathdowne St, east side, near Faraday'}
            accessibilityLabel="Spot name" />
          <View style={[s.between, { marginTop: space(1.5) }]}>
            <View style={{ flex: 1 }}>
              <T bold>Spaces, roughly</T>
              <T size="sm" color={colors.textMuted}>Others can correct it.</T>
            </View>
            <View style={s.stepper}>
              <IconButton icon="minus" label="Fewer spaces" onPress={() => setBays((b) => Math.max(1, b - step))} />
              <T size="lg" heavy mono>{String(bays)}</T>
              <IconButton icon="plus" label="More spaces" onPress={() => setBays((b) => Math.min(maxBays, b + step))} />
            </View>
          </View>
        </Card>

        <Card>
          <T bold>Rules on the sign</T>
          {rules.map((r, i) => editing === i ? (
            <RuleEditor key={i} initial={r} onCancel={() => setEditing(null)}
              onDelete={() => { setRules(rules.filter((_, j) => j !== i)); setEditing(null); }}
              onDone={(nr) => { setRules(sortRules(rules.map((x, j) => (j === i ? nr : x)))); setEditing(null); }} />
          ) : (
            <View key={i} style={s.between}>
              <View style={{ flex: 1 }}><RuleRow rule={r} /></View>
              <Pressable accessibilityRole="button" accessibilityLabel="Edit rule" hitSlop={8} onPress={() => setEditing(i)} style={s.edit}>
                <T size="sm" bold color={colors.accentInk}>Edit</T>
              </Pressable>
            </View>
          ))}
          {!rules.length && editing === null && closest.length > 0 && (
            <View style={{ gap: space(1) }}>
              <T size="sm" color={colors.textMuted}>Same sign as a spot nearby? Tap to copy its rules, then check them.</T>
              {closest.map(({ sp, m }) => (
                <Pressable key={sp.id} accessibilityRole="button" accessibilityLabel={`Copy rules from ${sp.label}`}
                  onPress={() => { haptic.select(); setRules(sortRules(sp.rules.slice(0, MAX_RULES))); setError(null); }}
                  style={s.nearby}>
                  <View style={s.between}>
                    <SpotName label={sp.label} style={{ flex: 1 }} />
                    <T size="sm" color={colors.textMuted}>{distanceLabel(m)}</T>
                  </View>
                  {sp.rules.slice(0, 3).map((r, i) => <T key={i} size="sm" color={colors.textMuted} numberOfLines={1}>{formatRule(r)}</T>)}
                  {sp.rules.length > 3 && <T size="sm" color={colors.textMuted}>{`+${sp.rules.length - 3} more`}</T>}
                </Pressable>
              ))}
            </View>
          )}
          {editing === 'new' ? (
            <RuleEditor initial={NEW_RULE} onCancel={() => setEditing(null)}
              onDone={(nr) => { setRules(sortRules([...rules, nr])); setEditing(null); setError(null); }} />
          ) : rules.length < MAX_RULES && editing === null && (
            <Button small kind="secondary" label="Add a rule" icon={<SymbolView name={ICONS.plus} size={20} tintColor={colors.text} />} onPress={() => setEditing('new')} />
          )}
        </Card>

        <Card>
          <PayAppSelect value={app} onChange={setApp} />
          <Input value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="Price per hour, e.g. 3.20 (optional)"
            accessibilityLabel="Price in dollars per hour" />
        </Card>
      </ScrollView>

      <Footer>
        {error && <ErrorText>{error}</ErrorText>}
        <Button label="Post" onPress={post} loading={busy} />
        <T size="sm" color={colors.textMuted} style={{ textAlign: 'center' }}>Others will see this. Copy the sign exactly.</T>
      </Footer>
    </KeyboardAvoidingView>
  );
}

const s = themed(() => StyleSheet.create({
  tiles: { flexDirection: 'row', gap: space(1), paddingHorizontal: space(2), paddingTop: space(1) },
  tile: {
    flex: 1, minHeight: 112, borderRadius: radius.card, backgroundColor: colors.sunken, overflow: 'hidden', borderWidth: rule, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  photoHit: { flex: 1, paddingTop: space(1), alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  gallery: { position: 'relative', bottom: 0, right: 0, alignSelf: 'flex-end', margin: space(1) }, // in flow, under the text
  movePin: {
    position: 'absolute', bottom: space(1), right: space(1), minHeight: 36, paddingHorizontal: space(1.5), borderRadius: radius.chip,
    backgroundColor: colors.surface, justifyContent: 'center',
  },
  note: { position: 'absolute', top: 0, left: 0, right: 0, padding: space(1), backgroundColor: colors.surface },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space(1) },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space(1) },
  nearby: { minHeight: 44, padding: space(1), borderRadius: radius.control, backgroundColor: colors.sunken },
  edit: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
}));
