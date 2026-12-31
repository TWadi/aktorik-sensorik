// Physics and every number of sheet S01 (sensor basics).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TRANSMITTER as R, NO_ERROR, PT100, BATHTUB, sensitivity, outputSpan, idealOutput, bow, realOutput, deviation,
  percentOfRange, localSensitivity, worstDeviation, lagReading, settledFraction, failureRate, survival, lifePhase,
} from '../js/physics/sensorbasics.js';

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b} ± ${tol}`);
const err = (o) => ({ ...NO_ERROR, ...o });

test('ideal curve, sensitivity, resolution', () => {
  near(sensitivity(R.x0, R.y0, R.x1, R.y1), 0.1);
  near(outputSpan(R), 10);
  near(idealOutput(0, R), 0); near(idealOutput(60, R), 6); near(idealOutput(100, R), 10);
  near(0.01 / 0.1, 0.1);
  near(idealOutput(3, { x0: 1, x1: 5, y0: 4, y1: 20 }), 12);
  near(bow(0), 0); near(bow(0.5), 1); near(bow(1), 0);
});

test('error shapes: values of the "try it" list', () => {
  for (const x of [0, 37, 100]) { near(deviation(x, R, NO_ERROR), 0); near(deviation(x, R, err({ offset: 0.5 })), 0.5); }
  near(percentOfRange(0.5, R), 5);
  near(deviation(0, R, err({ gain: 0.1 })), 0); near(deviation(100, R, err({ gain: 0.1 })), 1);
  near(deviation(50, R, err({ nonlin: 0.1 })), 1); near(worstDeviation(R, err({ nonlin: 0.1 })).x, 50);
  near(realOutput(50, R, err({ hyst: 0.1 }), 1), 4.5); near(realOutput(50, R, err({ hyst: 0.1 }), -1), 5.5);
  near(realOutput(50, R, err({ hyst: 0.1 })), 5);
  near(percentOfRange(6.3 - 6, R), 3);
});

test('local sensitivity is the slope of the real curve', () => {
  const e = err({ offset: 0.2, gain: 0.05, nonlin: -0.04, hyst: 0.06 });
  for (const dir of [-1, 0, 1]) {
    for (const x of [10, 50, 90]) near(localSensitivity(x, R, e, dir), (realOutput(x + 1e-4, R, e, dir) - realOutput(x - 1e-4, R, e, dir)) / 2e-4, 1e-7);
  }
  near(localSensitivity(42, R, NO_ERROR), 0.1);
});

test('worst deviation agrees with a brute-force search and fits the plots', () => {
  for (const offset of [-1, 0, 0.3, 1]) for (const gain of [-0.1, 0, 0.1]) for (const nonlin of [-0.1, 0, 0.07, 0.1]) for (const hyst of [0, 0.1]) {
    const e = { offset, gain, nonlin, hyst };
    let max = 0;
    for (let x = 0; x <= 100; x += 0.25) for (const dir of [1, -1]) {
      max = Math.max(max, Math.abs(deviation(x, R, e, dir)));
      const y = realOutput(x, R, e, dir);
      assert.ok(y > -1.5 && y < 12.5, `curve leaves the plot: ${y}`);
    }
    const w = worstDeviation(R, e);
    near(Math.abs(w.dev), max, 1e-3);
    near(deviation(w.x, R, e, w.dir), w.dev, 1e-9);
    assert.ok(max * 1.05 <= 4);
  }
  near(worstDeviation(R, { offset: 1, gain: 0.1, nonlin: 0.1, hyst: 0.1 }).dev, 3.04, 0.005);
});

test('worked example: platinum resistor', () => {
  const eps = sensitivity(0, PT100.r0, 100, PT100.r100);
  near(PT100.r100 - PT100.r0, 38.51, 1e-9); near(eps, 0.3851); near(eps, 0.385, 5e-4);
  const range = { x0: 0, x1: 100, y0: PT100.r0, y1: PT100.r100 };
  near(idealOutput(50, range), 119.255);
  near(119.4 - 119.255, 0.145); near(percentOfRange(0.145, range), 0.38, 0.005);
  near(0.145 / eps, 0.4, 0.05);
});

test('first-order lag', () => {
  near(lagReading(20, 80, 2, -1), 20); near(lagReading(20, 80, 2, 0), 20);
  near(lagReading(20, 80, 2, 2), 57.9, 0.05); near(lagReading(20, 80, 2, 6), 77.0, 0.05);
  near(lagReading(80, 20, 2, 2), 42.1, 0.05);
  near(Math.exp(-1), 0.368, 5e-4); near(settledFraction(0), 0); near(settledFraction(1), 0.632, 5e-4);
  [[1, 63], [2, 86], [3, 95], [5, 99]].forEach(([n, pct]) => near(100 * settledFraction(n), pct, 0.5));
  near(20 + 60 * 0.632, 57.9, 0.05);
  assert.ok(3 * 5 < 16); // slowest probe reaches 95 % inside the plot
  assert.ok(lagReading(20, 80, 2, 1) < 80 * 0.6);
});

test('bathtub curve', () => {
  assert.ok(failureRate(0) > failureRate(3) && failureRate(8) < failureRate(3) && failureRate(20) > failureRate(12));
  near(failureRate(0), 0.105); near(failureRate(8), 0.005, 2e-4); near(failureRate(20), 0.205, 1e-6);
  let sum = 0; // numeric integral of the rate
  for (let k = 0; k < 20000; k++) sum += failureRate((k + 0.5) / 1000) / 1000;
  near(survival(20), Math.exp(-sum), 1e-6); near(survival(0), 1);
  const alive = (t) => Math.round(100 * survival(t));
  assert.equal(100 - alive(3), 8); assert.equal(alive(3) - alive(12), 5);
  assert.deepEqual([0, 2.9, 3, 11.9, 12, 20].map((t) => lifePhase(t)), ['early', 'early', 'constant', 'constant', 'wear', 'wear']);
  assert.equal(BATHTUB.life, 20);
  assert.equal(new Set(Array.from({ length: 100 }, (_, k) => (k * 37 + 11) % 100)).size, 100);
});

test('quiz', () => {
  near(sensitivity(0, 0.5, 10, 4.5), 0.4);
  near(percentOfRange(5.15 - 5, R), 1.5, 1e-9);
  near(3 * 0.8, 2.4);
});
