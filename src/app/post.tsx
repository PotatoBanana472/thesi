// Post a spot: kerb or car park, sign photo, pin, label, roughly how many spaces, the sign's rules.
import { useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';
import { Alert, Animated, BackHandler, Keyboard, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { router, useIsFocused } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { SymbolView } from 'expo-symbols';
import { errorText, takePhoto, uploadSignPhoto } from '../features/actions.ts';
import { Map, MELBOURNE, type LatLng } from '../features/Map.tsx';
import { NEW_RULE, RuleEditor } from '../features/RuleEditor.tsx';
import { useSwapFade } from '../hooks/motion.ts';
import { useLocation } from '../hooks/useLocation.ts';
import { bboxOf, distanceLabel, distanceM, splitLabel, stretch } from '../geo.ts';
import { haptic } from '../haptics.ts';
import { firstAround } from '../milestones.ts';
import { useCreateSpot, useSession, useSpots, type Bbox, type SpotCard, type SpotKind } from '../queries.ts';
import { formatRule, parsePrice, sortRules, type Rule } from '../rules.ts';
import { colors, PAINT, radius, rule, space, themed, useScheme } from '../theme.ts';
import { Button, Card, ErrorText, Footer, Header, IconButton, ICONS, Input, payOptions, Segmented, T } from '../ui/index.tsx';

const MAX_RULES = 10;

export default function PostScreen() {
  useScheme();
  const tight = useWindowDimensions().fontScale > 1.15; // large text: trim padding so the form still fits one screen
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
  const covered = editing !== null; // the rule editor is over the form
  const fade = useSwapFade(covered);
  // The form stays mounted underneath, so a focused spot name has to be told to let go of the keyboard.
  useEffect(() => { if (covered) Keyboard.dismiss(); }, [covered]);
  const [copied, setCopied] = useState(false); // rules came from a nearby sign
  const [noRules, setNoRules] = useState(false); // Post tapped without a rule
  const [priceOpen, setPriceOpen] = useState(false);
  const priceFade = useSwapFade(priceOpen);
  const [sheet, setSheet] = useState<'nearby' | 'pay' | null>(null);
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
    const dirty = !!photo || !!a || kind !== 'kerb' || bays !== 4 || rules.length > 0 || !!price || !!app || label !== autoLabel.current;
    if (!dirty) return router.back();
    Alert.alert('Discard this spot?', "What you've entered will be lost.", [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => router.back() },
    ]);
  };
  const focused = useIsFocused(); // sign-in on top handles its own Back
  useEffect(() => {
    if (!focused) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (editing !== null) setEditing(null); else if (mapOpen) setMapOpen(false); else close(); return true; });
    return () => sub.remove();
  });

  const copy = (sp: SpotCard) => {
    haptic.select();
    setRules(sortRules(sp.rules.slice(0, MAX_RULES)));
    setCopied(true); setNoRules(false); setError(null); setSheet(null);
  };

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
    if (!userId) return router.push({ pathname: '/sign-in', params: { why: 'post' } });
    if (!pin) return setError('Finding your location…');
    if (guessed) return setError('Move the pin to the spot first.');
    if (name.length < 3 || name.length > 120) return setError('Give the spot a name of 3 to 120 characters.');
    if (!rules.length) { setError(null); return setNoRules(true); }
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

  const icon = (name: keyof typeof ICONS, color: string = colors.text) => <SymbolView name={ICONS[name]} size={20} tintColor={color} />;
  const suggest = ({ sp, m }: (typeof closest)[number]) => (
    <Pressable key={sp.id} accessibilityRole="button" accessibilityLabel={`Copy rules from ${sp.label}`} onPress={() => copy(sp)} style={s.suggest}>
      {icon('copy')}
      <View style={{ flex: 1 }}>
        <T size="sm" bold>{`Same as ${splitLabel(sp.label).title}, ${distanceLabel(m).replace(' ', '\u00a0')}?`}</T>
        <T size="sm" color={colors.textMuted} numberOfLines={tight ? 1 : 2}>{sp.rules.map(formatRule).join('; ')}</T>
      </View>
    </Pressable>
  );
  const pickKind = (k: SpotKind) => {
    setKind(k);
    if (k === 'kerb') return setBays((b) => Math.min(50, b));
    setA(null); setB(null); setBays((b) => Math.max(b, 20));
  };
  const pay = payOptions();

  // The rule editor draws over the form instead of replacing it: a remounted map thumbnail is blank for a few frames.
  return (
    <View style={{ flex: 1 }}>
    <Animated.View style={{ flex: 1, opacity: fade }} pointerEvents={covered ? 'none' : 'auto'}
      accessibilityElementsHidden={covered} importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <Header onBack={close} close title="Post a spot" />
      <ScrollView contentContainerStyle={{ gap: space(tight ? 0.5 : 1) }} keyboardShouldPersistTaps="handled">
        <View style={s.tiles}>
          <View style={s.tile}>
            <Pressable accessibilityRole="button" accessibilityLabel={photo ? 'Retake sign photo' : 'Photograph the sign'}
              onPress={() => pickPhoto()} style={[StyleSheet.absoluteFill, { alignItems: 'center' }]}>
              {photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" />
                : <View style={s.snap}>{icon('camera')}<T bold>Snap the sign</T></View>}
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={photo ? 'Retake photo' : 'Choose sign photo from gallery'}
              onPress={() => pickPhoto(photo ? 'camera' : 'library')} style={s.tileBtn}>
              <T size="sm" bold>{photo ? 'Retake' : 'Gallery'}</T>
            </Pressable>
          </View>
          <View style={s.tile}>
            {pin
              ? <Map key={`${pin.lat},${pin.lng}`} center={pin} zoom={17} pins={pins} style={StyleSheet.absoluteFill} />
              : <T color={colors.textMuted}>Locating…</T>}
            {guessed && <View style={s.note}><T size="sm">{locError ?? 'Location is off.'} Move the pin.</T></View>}
            {pin && <Pressable accessibilityRole="button" onPress={() => setMapOpen(true)} style={s.tileBtn}><T size="sm" bold>Move pin</T></Pressable>}
          </View>
        </View>

        <Card style={[{ paddingVertical: space(1) }, tight && s.tightCard]}>
          <View style={s.row}>
            <Segmented equal value={kind} onChange={pickKind} options={[{ value: 'kerb', label: 'Kerb' }, { value: 'car_park', label: 'Car park' }]} />
          </View>
          <View style={{ gap: 2 }}>
            <T size="sm" color={colors.textMuted}>Spot name</T>
            <Input value={label} onChangeText={setLabel} maxLength={120} placeholder={kind === 'car_park' ? 'e.g. Box Hill station car park' : 'e.g. Rathdowne St, east side, near Faraday'}
              accessibilityLabel="Spot name" />
          </View>
          <View style={s.between}>
            <T bold style={{ flex: 1 }}>Spaces, roughly</T>
            <IconButton bordered icon="minus" label="Fewer spaces" onPress={() => setBays((b) => Math.max(1, b - step))} />
            <T size="lg" heavy mono style={s.count}>{String(bays)}</T>
            <IconButton bordered icon="plus" label="More spaces" onPress={() => setBays((b) => Math.min(maxBays, b + step))} />
          </View>
        </Card>

        <Card style={[{ gap: space(0.5), paddingVertical: space(tight ? 0.5 : 1) }, noRules && { borderColor: colors.text, borderWidth: 2 }]}>
          <View style={[s.between, !rules.length && { minHeight: 0 }]}>
            <View style={{ flex: 1 }}>
              <T bold>{copied && rules.length ? 'Check the copied rules' : 'Rules on the sign'}</T>
              {noRules && (
                <View accessibilityRole="alert" style={[s.row, { gap: space(0.5) }]}>{icon('error')}<T size="sm" bold style={{ flex: 1 }}>Add at least one rule from the sign.</T></View>
              )}
            </View>
            {rules.length > 0 && rules.length < MAX_RULES && (
              <Pressable accessibilityRole="button" onPress={() => setEditing('new')} style={s.add}>
                {icon('plus', colors.accentInk)}<T size="sm" bold color={colors.accentInk}>Add a rule</T>
              </Pressable>
            )}
          </View>
          {rules.map((r, i) => (
            <View key={i} style={[s.between, s.divider]}>
              <T type="label" numberOfLines={2} style={{ flex: 1 }}>{formatRule(r)}</T>
              <Pressable accessibilityRole="button" accessibilityLabel="Edit rule" onPress={() => setEditing(i)} style={s.edit}>
                <T size="sm" bold color={colors.accentInk}>Edit</T>
              </Pressable>
            </View>
          ))}
          {!rules.length && closest[0] && suggest(closest[0])}
          {!rules.length && (
            <View style={s.row}>
              <Button small kind="secondary" label="Add a rule" icon={icon('plus')} onPress={() => setEditing('new')} style={{ flex: 1, minHeight: 48 }} />
              {closest.length > 1 && <Button small kind="secondary" label="More nearby" onPress={() => setSheet('nearby')} style={{ minHeight: 48 }} />}
            </View>
          )}
        </Card>

        <Animated.View style={{ opacity: priceFade }}>
        {priceOpen ? (
          <Card style={{ flexDirection: 'row', gap: space(1.5), paddingVertical: space(1) }}>
            <View style={[s.half, { flex: 1.3 }]}>
              <T size="sm" color={colors.textMuted}>Pay with</T>
              <Pressable accessibilityRole="button" accessibilityLabel={`Pay with: ${pay.find((o) => o.value === app)?.label}`} onPress={() => setSheet('pay')} style={s.pay}>
                <T bold style={{ flex: 1 }}>{pay.find((o) => o.value === app)?.label}</T>
                <SymbolView name={ICONS.chevron} size={20} tintColor={colors.textMuted} style={{ transform: [{ rotate: '90deg' }] }} />
              </Pressable>
            </View>
            <View style={s.half}>
              <T size="sm" color={colors.textMuted}>Price per hour</T>
              <View style={s.row}>
                <T bold>$</T>
                <Input value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="3.20" accessibilityLabel="Price in dollars per hour" style={{ flex: 1, minWidth: 0 }} />
              </View>
            </View>
          </Card>
        ) : (
          <Card style={{ padding: 0 }}>
            <Pressable accessibilityRole="button" onPress={() => setPriceOpen(true)} style={[s.addPrice, tight && { minHeight: 48 }]}>{icon('plus')}<T bold>Add price (optional)</T></Pressable>
          </Card>
        )}
        </Animated.View>
      </ScrollView>

      <Footer>
        {error && <ErrorText>{error}</ErrorText>}
        <Button label="Post" onPress={post} loading={busy} />
      </Footer>

      <Modal visible={sheet !== null} transparent animationType="fade" onRequestClose={() => setSheet(null)}>
        <View style={s.scrim}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setSheet(null)} style={{ flex: 1 }} />
          <View style={s.sheet}>
            <View style={s.between}>
              <View style={{ flex: 1 }}>
                <T bold>{sheet === 'pay' ? 'Pay with' : 'Copy a nearby sign'}</T>
              </View>
              <IconButton icon="close" label="Close" onPress={() => setSheet(null)} />
            </View>
            {sheet === 'nearby' && closest.map(suggest)}
            {sheet === 'pay' && pay.map((o) => (
              <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ checked: o.value === app }}
                onPress={() => { setApp(o.value); setSheet(null); }} style={[s.row, { minHeight: 48 }]}>
                {o.icon}
                <T bold={o.value === app} style={{ flex: 1 }}>{o.label}</T>
                {o.value === app && icon('check')}
              </Pressable>
            ))}
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
    </Animated.View>
    {editing !== null && (
      // Opaque and not faded itself, so the form never shows through while the editor fades in.
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]} accessibilityViewIsModal>
        <Animated.View style={{ flex: 1, opacity: fade }}>
        <RuleEditor initial={editing === 'new' ? NEW_RULE : rules[editing]} onCancel={() => setEditing(null)}
          onDelete={editing === 'new' ? undefined : () => {
            const left = rules.filter((_, j) => j !== editing);
            setRules(left);
            if (!left.length) setCopied(false);
            setEditing(null);
          }}
          onDone={(nr) => {
            setRules(sortRules(editing === 'new' ? [...rules, nr] : rules.map((x, j) => (j === editing ? nr : x))));
            setNoRules(false); setError(null); setEditing(null);
          }} />
        </Animated.View>
      </View>
    )}
    </View>
  );
}

const s = themed(() => StyleSheet.create({
  tiles: { flexDirection: 'row', gap: space(1), paddingHorizontal: space(2) },
  tile: {
    flex: 1, height: 88, borderRadius: radius.card, backgroundColor: colors.sunken, overflow: 'hidden', borderWidth: rule, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  tileBtn: {
    position: 'absolute', bottom: 2, right: 2, minHeight: 48, minWidth: 72, paddingHorizontal: space(1.5), borderRadius: radius.control,
    backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
  },
  note: { position: 'absolute', top: 0, left: 0, right: 0, padding: space(1), backgroundColor: colors.surface },
  snap: { position: 'absolute', top: 10, flexDirection: 'row', alignItems: 'center', gap: space(0.5) },
  tightCard: { paddingVertical: space(0.5), gap: space(0.5) },
  row: { flexDirection: 'row', alignItems: 'center', gap: space(1) },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space(1), minHeight: 48 },
  count: { minWidth: 32, textAlign: 'center' },
  suggest: {
    flexDirection: 'row', alignItems: 'center', gap: space(1), minHeight: 48, paddingHorizontal: space(1), paddingVertical: space(0.5),
    borderRadius: radius.control, backgroundColor: colors.sunken,
  },
  add: { flexDirection: 'row', alignItems: 'center', gap: space(0.5), minHeight: 48, paddingLeft: space(0.5) },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  edit: { width: 48, height: 48, alignItems: 'flex-end', justifyContent: 'center' },
  half: { flex: 1, gap: space(0.5) },
  pay: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: space(1), borderWidth: 2, borderColor: colors.border, borderRadius: radius.control },
  addPrice: { flexDirection: 'row', alignItems: 'center', gap: space(1), minHeight: 52, paddingHorizontal: space(1.5) },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card,
    padding: space(2), paddingBottom: space(4), gap: space(1),
  },
}));
