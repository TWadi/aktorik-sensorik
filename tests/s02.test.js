// Numbers used in the texts, tables, examples and quiz of sheet S02.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STRAIN_GAUGE, gaugeDeltaR, bridgeOut, bridgeApprox, bridgeResistors, bridgeFactor } from '../js/physics/bridge.js';

const near = (a, b, rel = 1e-9) => assert.ok(Math.abs(a - b) <= Math.abs(b) * rel + 1e-12, `${a} is not close to ${b}`);
const { R, k } = STRAIN_GAUGE;

test('strain gauge: ΔR and where it comes from', () => {
  assert.equal(R, 350); assert.equal(k, 2);
  near(0.001 / 1, 1e-3); // 1 mm on 1 m
  near(gaugeDeltaR(R, k, 1e-3), 0.7);
  near(0.7 / 350, 0.002);
  near(R + gaugeDeltaR(R, k, -1e-3), 349.3);
  near((0.5 * 0.07) / 0.0001, 350); // ρ·l/A
  near((R * 1.001) / 0.999, 350.7, 1e-5); // longer and thinner at constant volume
});

test('one divider, then the difference of two', () => {
  const u1 = (r1, r2) => (5 * r1) / (r1 + r2);
  near(u1(350, 350), 2.5);
  near(u1(350.7, 350), 2.5025, 1e-5);
  near(u1(350.7, 350) - 2.5, bridgeOut(350.7, 350, 350, 350, 5), 1e-9);
  near(bridgeOut(350.7, 350, 350, 350, 5), 2.4975e-3, 1e-4);
});

test('balanced bridge: R1·R3 = R2·R4', () => {
  assert.equal(100 * 300, 200 * 150);
  assert.ok(Math.abs(bridgeOut(100, 200, 300, 150, 5)) < 1e-12);
  assert.equal((120 * 200) / 240, 100);
  assert.ok(Math.abs(bridgeOut(120, 240, 200, 100, 5)) < 1e-12);
});

test('approximation and derivation of the quarter bridge', () => {
  near(bridgeOut(R + 0.7, R, R, R, 1), 0.7 / (4 * R + 2 * 0.7)); // exact intermediate line
  near(4 * R, 1400);
  near(0.7 / 1400, 0.0005);
  near(bridgeApprox(0.7, 0, 0, 0, R, 5), 2.5e-3);
  near(1 - bridgeOut(R + 0.7, R, R, R, 5) / 2.5e-3, 0.001, 0.01);
  // signs + − + −
  [1, -1, 1, -1].forEach((sign, pos) => {
    const d = [0, 0, 0, 0].map((_, j) => (j === pos ? 0.7 : 0));
    assert.equal(Math.sign(bridgeApprox(...d, R, 5)), sign);
    assert.equal(Math.sign(bridgeOut(...d.map((v) => R + v), 5)), sign);
  });
});

test('table: quarter, half, full', () => {
  for (const [kind, mV, factor] of [['quarter', 2.5, 0.25], ['half', 5, 0.5], ['full', 10, 1]]) {
    assert.equal(bridgeFactor(kind), factor);
    near(factor * k * 1e-3 * 5 * 1000, mV);
    near(bridgeOut(...bridgeResistors(kind, R, 0.7), 5) * 1000, mV, kind === 'quarter' ? 2e-3 : 1e-9);
  }
});

test('temperature example', () => {
  near(1 / (350 * 2), 0.00143, 2e-3);
  assert.equal(bridgeApprox(1, 1, 1, 1, R, 5), 0);
  near(351.7 + 350.3, 702);
  const warm = bridgeOut(351.7, 350.3, 351.7, 350.3, 5);
  near(warm, 9.97e-3, 1e-3);
  near(warm, (5 * (351.7 - 350.3)) / 702, 1e-9);
  near(1 - warm / 10e-3, 0.003, 0.06);
});

test('pressure sensor example and quiz', () => {
  near(gaugeDeltaR(R, k, 5e-4), 0.35);
  const ua = bridgeOut(...bridgeResistors('full', R, 0.35), 5);
  near(ua, 5e-3);
  near(2.5 / ua, 500);
  near(500 * bridgeOut(...bridgeResistors('full', R, gaugeDeltaR(R, k, 2.5e-4)), 5), 1.25);
  near(bridgeOut(...bridgeResistors('full', R, 0.35), 10), 10e-3);
  assert.ok(Math.abs(bridgeOut(350.7, 350.7, R, R, 5)) < 1e-15);
  near(2.5 / 0.0025, 1000);
});
