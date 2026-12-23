// Shared motion: reduced-motion setting and enter/exit presence. RN Animated + native driver (no Reanimated: that needs a rebuild).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, LayoutAnimation } from 'react-native';

/** Strong ease-out: starts fast, so the UI answers at once. Used for enter and exit. */
export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

/** The next layout change (rows appearing, leaving, moving) eases instead of jumping. Call right before the state change. */
export const reflow = (reduce: boolean, ms = 200) => { if (!reduce) LayoutAnimation.configureNext(LayoutAnimation.create(ms, 'easeInEaseOut', 'opacity')); };

/** The OS "reduce motion" setting, live. */
export function useReducedMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((r) => { if (alive) setReduce(r); });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => { alive = false; sub.remove(); };
  }, []);
  return reduce;
}

/** 0→1 on show, 1→0 on hide; `mounted` stays true until the exit finishes. Exit is faster than enter. */
export function usePresence(show: boolean, inMs = 200, outMs = 150) {
  const [v] = useState(() => new Animated.Value(show ? 1 : 0));
  const [mounted, setMounted] = useState(show);
  if (show && !mounted) setMounted(true);
  useEffect(() => {
    // Starts from the current value, so a reopen mid-exit turns around instead of jumping.
    const a = Animated.timing(v, { toValue: show ? 1 : 0, duration: show ? inMs : outMs, easing: EASE_OUT, useNativeDriver: true });
    a.start(({ finished }) => { if (finished && !show) setMounted(false); });
    return () => a.stop();
  }, [show, v, inMs, outMs]);
  return { v, mounted };
}

/** Opacity that dips to `from` and eases back to 1 whenever `key` changes (not on mount): content swapped in place reads as one change, not a hard cut. */
export function useSwapFade(key: unknown, from = 0.3, ms = 180) {
  const reduce = useReducedMotion();
  const [v] = useState(() => new Animated.Value(1));
  const last = useRef(key);
  useLayoutEffect(() => { // before paint: no frame of the new content at full opacity
    if (last.current === key) return;
    last.current = key;
    if (reduce) return;
    v.setValue(from);
    Animated.timing(v, { toValue: 1, duration: ms, easing: EASE_OUT, useNativeDriver: true }).start();
  }, [key, reduce, v, from, ms]);
  return v;
}
