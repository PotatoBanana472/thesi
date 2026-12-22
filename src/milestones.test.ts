// Run: node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test src/milestones.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { confirmedLine, firstAround, nextMilestone, progressLine } from './milestones.ts';

test('next milestone', () => {
  assert.deepEqual([0, 1, 4, 5, 99, 100].map(nextMilestone), [1, 5, 5, 10, 100, null]);
  assert.equal(progressLine(7), '7 reports. 3 more to reach 10.');
  assert.equal(progressLine(10), '10 reports, a new milestone. Next: 25.');
  assert.equal(progressLine(1), 'Your first report. Next milestone: 5.');
  assert.equal(progressLine(120), '120 reports. Every milestone reached.');
  assert.equal(confirmedLine(1), 'Other drivers confirmed your reports once.');
});

test('first around here only when the area was fetched and is empty', () => {
  const at = { lat: -37.8, lng: 144.96 };
  const bbox = { minLat: -37.81, maxLat: -37.79, minLng: 144.95, maxLng: 144.97 };
  const far = { lat: -37.795, lng: 144.96 }; // ~550 m
  const near = { lat: -37.8005, lng: 144.96 }; // ~55 m
  assert.equal(firstAround(at, []), false);
  assert.equal(firstAround(at, [{ bbox, spots: [] }]), true);
  assert.equal(firstAround(at, [{ bbox, spots: [far] }]), true);
  assert.equal(firstAround(at, [{ bbox, spots: [near] }]), false);
  assert.equal(firstAround(at, [{ bbox: { ...bbox, maxLat: -37.7995 }, spots: [] }]), false); // edge inside 200 m
  assert.equal(firstAround(at, [{ bbox, spots: Array(300).fill(far) }]), false);
});
