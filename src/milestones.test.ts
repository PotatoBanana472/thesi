// Run: node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test src/milestones.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carLine, carTier, firstAround, helpedMilestone, nextMilestone, pointsLine, pointsOf, progressLine } from './milestones.ts';

test('next milestone', () => {
  assert.deepEqual([0, 1, 4, 5, 99, 100].map(nextMilestone), [1, 5, 5, 10, 100, null]);
  assert.equal(progressLine(0), 'No spots posted yet.');
  assert.equal(pointsOf(3, 10), 32);
  assert.equal(progressLine(7), '7 spots. 3 more to reach 10.');
  assert.equal(progressLine(10), '10 spots, a new milestone. Next: 25.');
  assert.equal(progressLine(1), 'Your first spot. Next milestone: 5.');
  assert.equal(progressLine(120), '120 spots. Every milestone reached.');
  assert.equal(pointsLine(1, 2, 0), '8 points');
  assert.equal(pointsLine(1, 2, 1), '8 points. Confirmed by others once.');
});

test('car tier is the highest milestone reached', () => {
  assert.deepEqual([0, 1, 4, 5, 9, 10, 25, 50, 99, 100, 250].map(carTier), [0, 0, 0, 1, 1, 2, 3, 4, 4, 5, 5]);
});

test('drivers helped: each milestone once, and only the highest after a jump', () => {
  assert.equal(helpedMilestone(0, 0), null);
  assert.equal(helpedMilestone(1, 0), 1);
  assert.equal(helpedMilestone(4, 1), null);
  assert.equal(helpedMilestone(12, 1), 10);
  assert.equal(helpedMilestone(3, 5), null); // the count can fall when a spot is deleted
});

test('the celebration names the car earned and the next one', () => {
  assert.equal(carLine(1), 'New car: hatchback. Next: ute at 5.');
  assert.equal(carLine(7), '7 spots. 3 more for the wagon.');
  assert.equal(carLine(10), 'New car: wagon. Next: SUV at 25.');
  assert.equal(carLine(100), 'New car: coupe. Every milestone reached.');
  assert.equal(carLine(120), '120 spots. Every milestone reached.');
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
