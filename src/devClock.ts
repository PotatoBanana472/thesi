// Dev-only fake clock for marketing screenshots: EXPO_PUBLIC_FAKE_NOW=2026-12-16T15:30:00+11:00 npx expo start
// Shifts every `new Date()` / `Date.now()` by a fixed offset, so the clock still ticks. Never active in release builds.
const fake = process.env.EXPO_PUBLIC_FAKE_NOW;
if (__DEV__ && fake) {
  const Real = Date;
  const off = Real.parse(fake) - Real.now();
  class FakeDate extends Real {
    constructor(...a: unknown[]) {
      if (a.length) super(...(a as [number])); else super(Real.now() + off);
    }
    static now() { return Real.now() + off; }
  }
  globalThis.Date = FakeDate as DateConstructor;
}
export {};
