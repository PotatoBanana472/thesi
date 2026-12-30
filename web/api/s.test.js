// The share page's copy of formatRule must read the same as the app's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esc, formatRule } from './s.js';
import { formatRule as appFormatRule, setClock24 } from '../../src/rules.ts';

const rules = [
  { type: 'timed', days: [1, 2, 3, 4, 5], start_time: '08:00:00', end_time: '18:00:00', max_stay_min: 120, public_holidays_excepted: false },
  { type: 'metered', days: [6, 7], start_time: '00:00', end_time: '00:00', max_stay_min: null, public_holidays_excepted: true },
  { type: 'clearway', days: [1, 3, 5], start_time: '07:00', end_time: '09:30', max_stay_min: null, public_holidays_excepted: false },
  { type: 'timed', days: [1, 2, 3, 4, 5, 6, 7], start_time: '09:00', end_time: '17:00', max_stay_min: 15, public_holidays_excepted: false },
  { type: 'timed', days: [6, 7, 8], start_time: '09:00', end_time: '17:00', max_stay_min: 180, public_holidays_excepted: false },
];

test('formatRule matches src/rules.ts', () => {
  setClock24(false); // the share page is 12-hour only
  for (const r of rules) assert.equal(formatRule(r), appFormatRule(r));
});

test('esc', () => assert.equal(esc(`<a href="x">'&`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;'));
