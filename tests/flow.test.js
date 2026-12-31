// Flow measurement (sheet S09): every number used in the texts, examples, prompts and quiz.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FLUIDS, pipeArea, volumeFlow, toLitresPerSecond, throatSpeed, dynamicPressure, bernoulliP2,
  venturiDeltaP, venturiSpeed, pitotSpeed, transitTimes, transitSpeed, exaggeratedTimes,
  travelTable, travelTotal, positionAfter,
} from '../js/physics/flow.js';

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} should be ${b} ± ${tol}`);
const { water, air } = FLUIDS;
const deg45 = Math.PI / 4;

test('volume flow: 50 mm pipe at 0.6 m/s gives 1.18 L/s', () => {
  near(pipeArea(0.05), 0.00196, 5e-6);
  near(volumeFlow(pipeArea(0.05), 0.6), 0.00118, 5e-6);
  near(toLitresPerSecond(volumeFlow(pipeArea(0.05), 0.6)), 1.18, 0.005);
});

test('continuity: half the diameter, four times the speed', () => {
  near(throatSpeed(0.6, 0.05, 0.025), 2.4, 1e-12);
  near(throatSpeed(0.5, 0.04, 0.02), 2, 1e-12); // quiz
  near(volumeFlow(pipeArea(0.05), 0.6), volumeFlow(pipeArea(0.025), 2.4), 1e-12);
});

test('Bernoulli: 180 Pa, 2880 Pa and a drop of 2700 Pa', () => {
  near(dynamicPressure(water.rho, 0.6), 180, 1e-9);
  near(dynamicPressure(water.rho, 2.4), 2880, 1e-9);
  near(bernoulliP2(5000, water.rho, 0.6, 2.4), 2300, 1e-9);
  near(venturiDeltaP(water.rho, 0.6, 0.05, 0.025), 2700, 1e-9);
});

test('Venturi: prompts of the animation', () => {
  near(venturiDeltaP(water.rho, 1.2, 0.05, 0.025), 10800, 1e-8);
  near(venturiDeltaP(water.rho, 0.6, 0.05, 0.045), 94, 0.5);
  near(venturiDeltaP(water.rho, 0.06, 0.05, 0.025) / venturiDeltaP(water.rho, 0.6, 0.05, 0.025), 0.01, 1e-12);
  assert.ok(venturiDeltaP(water.rho, 1.5, 0.05, 0.02) < 50000, 'fits the largest scale of the riser tubes');
});

test('Venturi example: 3000 Pa gives 0.632 m/s, 2.53 m/s and 1.24 L/s', () => {
  near((2 * 3000) / (1000 * 15), 0.4, 1e-12);
  const v1 = venturiSpeed(water.rho, 3000, 0.05, 0.025);
  near(v1, 0.632, 5e-4);
  near(throatSpeed(v1, 0.05, 0.025), 2.53, 5e-3);
  near(toLitresPerSecond(volumeFlow(pipeArea(0.05), v1)), 1.24, 5e-3);
});

test('Venturi: speed and pressure difference are inverse, edge cases give 0', () => {
  for (const v of [0.05, 0.6, 1.5]) for (const d of [0.02, 0.03, 0.045]) near(venturiSpeed(1000, venturiDeltaP(1000, v, 0.05, d), 0.05, d), v, 1e-9);
  assert.equal(venturiSpeed(1000, 0, 0.05, 0.025), 0);
  assert.equal(venturiSpeed(1000, -5, 0.05, 0.025), 0);
  assert.equal(venturiSpeed(1000, 100, 0.05, 0.05), 0);
});

test('Pitot tube: 31.6 m/s (114 km/h) and the quiz value 20 m/s', () => {
  near(pitotSpeed(air.rho, 600) ** 2, 1000, 1e-9);
  near(pitotSpeed(air.rho, 600), 31.6, 0.05);
  near(pitotSpeed(air.rho, 600) * 3.6, 114, 0.5);
  near(pitotSpeed(air.rho, 240), 20, 1e-9);
  assert.equal(pitotSpeed(air.rho, 0), 0);
  assert.equal(pitotSpeed(air.rho, -10), 0);
});

test('ultrasonic transit times: all numbers of the example', () => {
  near(0.5 * Math.cos(deg45), 0.354, 5e-4);
  near(water.c + 0.5 * Math.cos(deg45), 1480.354, 5e-4);
  near(water.c - 0.5 * Math.cos(deg45), 1479.646, 5e-4);
  const { T1, T2 } = transitTimes(0.05, water.c, 0.5, deg45);
  near(T1 * 1e6, 33.776, 5e-4);
  near(T2 * 1e6, 33.792, 5e-4);
  near((T2 - T1) * 1e9, 16.14, 5e-3);
  near(T1 * T2 * 1e9, 1.141, 5e-4);
  near((T2 - T1) / (T1 * T2), 14.14, 5e-3);
  near(0.05 / (2 * Math.cos(deg45)), 0.03536, 5e-6);
  near(transitSpeed(0.05, deg45, T1, T2), 0.5, 1e-9);
});

test('ultrasonic: the speed of sound drops out, the sign shows the direction', () => {
  for (const c of [1400, 1480, 1570]) for (const v of [-2, 0, 0.5, 2]) {
    const { T1, T2 } = transitTimes(0.05, c, v, deg45);
    near(transitSpeed(0.05, deg45, T1, T2), v, 1e-8);
    assert.equal(Math.sign(Math.round((T2 - T1) * 1e12)), Math.sign(v));
  }
  const { T1, T2 } = transitTimes(0.05, water.c, 2, deg45);
  assert.ok((T2 - T1) * 1e9 < 80, 'fits the difference bar');
  assert.ok(T2 * 1e6 < 40, 'fits the time bars');
});

test('exaggerated pulses: right order, equal without flow', () => {
  assert.deepEqual(exaggeratedTimes(1480, 0, deg45, 250, 2.5), { t1: 2.5, t2: 2.5 });
  const fast = exaggeratedTimes(1480, 2, deg45, 250, 2.5);
  assert.ok(fast.t1 > 1.5 && fast.t1 < 2.5 && fast.t2 > 2.5 && fast.t2 < 4);
  const back = exaggeratedTimes(1480, -2, deg45, 250, 2.5);
  near(back.t1, fast.t2, 1e-12);
});

test('travel table: particles spread out where the pipe is narrow', () => {
  const plain = travelTable(() => 1, 100, 50);
  near(travelTotal(plain), 100, 1e-9);
  near(positionAfter(plain, 33.3), 33.3, 1e-9);
  const narrow = travelTable((x) => (x < 50 ? 1 : 4), 100, 100);
  near(travelTotal(narrow), 62.5, 1e-9);
  near(positionAfter(narrow, 20) - positionAfter(narrow, 10), 10, 1e-9);
  near(positionAfter(narrow, 62) - positionAfter(narrow, 52), 40, 1e-9);
  assert.equal(positionAfter(narrow, -1), 0);
  assert.equal(positionAfter(narrow, 0), 0);
  assert.equal(positionAfter(narrow, 1000), 100);
});
