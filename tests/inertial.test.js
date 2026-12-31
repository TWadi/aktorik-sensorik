// Physics and every number of sheet S05 (acceleration and angular rate).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EPS0, SEISMIC as S, CAP_SENSOR as K, GYRO as G, naturalFrequency, dampingRatio, dampingConstant, staticDeflection,
  amplitudeRatio, phaseLag, resonancePeak, steadyDeflection, stepSeismic, classify, plateCapacitance,
  differentialCaps, capBridgeOut, capDividerOut, coriolisForce, senseDeflection,
} from '../js/physics/inertial.js';

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b} ± ${tol}`);
const deg = (r) => (r * 180) / Math.PI;

test('example sensor: natural frequency, damping, static deflection', () => {
  near(naturalFrequency(S.m, S.k), 1000, 1e-6);
  near(1000 / (2 * Math.PI), 159, 0.2);
  near(dampingRatio(S.m, S.k, S.c), 0.7); near(S.c / (2 * S.m * 1000), 0.7); near(dampingConstant(S.m, S.k, 0.7), 0.14);
  near(S.m * 10, 0.001); near(staticDeflection(S.m, S.k, 10) * 1e6, 10);
  near(10 / 1000 ** 2, 1e-5); near((10 / 10000 ** 2) * 1e6, 0.1); // z = a/ω0²
});

test('amplitude ratio and phase: texts, table, worked example', () => {
  near(amplitudeRatio(0, 0.7), 1); near(phaseLag(0, 0.7), 0);
  near(0.75 ** 2 + 0.7 ** 2, 1.0525); near(Math.sqrt(1.0525), 1.026, 5e-4);
  near(amplitudeRatio(0.5, 0.7), 0.975, 5e-4); near(deg(phaseLag(0.5, 0.7)), 43, 0.05);
  near(deg(Math.atan(0.7 / 0.75)), 43, 0.05); near(10 * amplitudeRatio(0.5, 0.7), 9.75, 0.005);
  near(amplitudeRatio(1, 0.7), 0.714, 5e-4); near(amplitudeRatio(1, 0.1), 5); near(deg(phaseLag(1, 0.3)), 90);
  near(amplitudeRatio(0.2, 0.1), 1.04, 0.005); near(amplitudeRatio(0.2, 0.7), 1, 0.005);
  near(amplitudeRatio(0.5, 0.1), 1.32, 0.005);
  near(amplitudeRatio(2, 0.1), 0.33, 0.005); near(amplitudeRatio(2, 0.7), 0.24, 0.005);
  near(10 * amplitudeRatio(0.3, 0.7), 10, 0.05); near(10 * amplitudeRatio(2.5, 0.7), 1.6, 0.05);
  near(deg(phaseLag(2, 0.7)), 180 + deg(Math.atan(2.8 / (1 - 4))), 1e-9); // "add 180°" rule
});

test('error below 5 % up to η = 0.59 for D = 0.7, no hump', () => {
  for (let e = 0; e <= 0.59; e += 0.01) assert.equal(classify(amplitudeRatio(e, 0.7)), 'ok');
  assert.equal(classify(amplitudeRatio(0.6, 0.7)), 'low');
  assert.equal(classify(amplitudeRatio(1, 0.1)), 'high');
  assert.equal(classify(1.08, 0.1), 'ok');
  assert.equal(resonancePeak(0.75), null); assert.equal(resonancePeak(0), null);
  assert.ok(resonancePeak(0.7).ratio < 1.001);
  const top = resonancePeak(0.1);
  for (let e = 0.1; e <= 2.5; e += 0.001) assert.ok(amplitudeRatio(e, 0.1) <= top.ratio + 1e-12);
  near(amplitudeRatio(top.eta, 0.1), top.ratio, 1e-9);
  assert.ok(top.ratio < 5.4 && top.ratio * 10 * 1.8 + 20 < 144 - 20); // stays in the plot and in the housing
});

test('steady deflection solves the equation of motion', () => {
  const D = 0.3, eta = 0.8, d = 1e-4;
  for (const th of [0.2, 1.7, 4]) {
    const z = (x) => steadyDeflection(eta, D, x);
    const v = (z(th + d) - z(th - d)) / (2 * d), acc = (z(th + d) - 2 * z(th) + z(th - d)) / d ** 2;
    near(eta * eta * acc + 2 * D * eta * v + z(th), Math.cos(th), 1e-5);
  }
});

test('time stepping: settles at the target, rings for small damping, matches the resonance', () => {
  const run = (D, seconds) => {
    let s = { z: 0, v: 0 }, max = 0;
    for (let k = 0; k < seconds * 480; k++) { s = stepSeismic(s, 1, 5, D, 1 / 480); max = Math.max(max, s.z); }
    return { ...s, max };
  };
  near(run(0.7, 10).z, 1, 1e-3); near(run(0.7, 10).max, 1.046, 0.02);
  near(run(0.1, 3).max, 1 + Math.exp((-Math.PI * 0.1) / Math.sqrt(0.99)), 0.03);
  assert.deepEqual(stepSeismic({ z: 2, v: 1 }, 1, 5, 0.1, 0), { z: 2, v: 1 });
  let s = { z: 0, v: 0 }, max = 0;
  for (let k = 0; k < 60000; k++) { s = stepSeismic(s, Math.cos((5 * k) / 1000), 5, 0.1, 1 / 1000); if (k > 50000) max = Math.max(max, s.z); }
  near(max, 5, 0.05);
});

test('differential capacitor', () => {
  near(EPS0 * 1e12, 8.85, 0.005);
  near(plateCapacitance(K.A, K.d0) * 1e12, 4.43, 0.005); near(plateCapacitance(K.A, K.d0, 3), 3 * plateCapacitance(K.A, K.d0));
  const c = differentialCaps(K.A, K.d0, 0.2e-6);
  near(c.c1 * 1e12, 4.92, 0.005); near(c.c2 * 1e12, 4.02, 0.005);
  near(differentialCaps(K.A, K.d0, 1.6e-6).c1 * 1e12, 22.1, 0.05);
  near(capBridgeOut(5, K.d0, 0.2e-6), 0.25); near(capBridgeOut(5, K.d0, 1.6e-6), 2); near(capBridgeOut(10, K.d0, 1.6e-6), 4);
  for (const um of [-1.6, -0.3, 0, 0.7, 1.6]) {
    const { c1, c2 } = differentialCaps(K.A, K.d0, um * 1e-6, 2);
    near(capDividerOut(5, c1, c2), capBridgeOut(5, K.d0, um * 1e-6), 1e-12);
  }
});

test('gyroscope', () => {
  near(coriolisForce(G.m, G.v, 1) * 1e10, 2); near(coriolisForce(G.m, G.v, 2) * 1e10, 4);
  near(coriolisForce(G.m, G.v, -2) * 1e10, -4); assert.equal(coriolisForce(G.m, G.v, 0), 0);
  near(senseDeflection(2e-10, G.ks) * 1e12, 10);
});

test('quiz', () => {
  near(staticDeflection(2e-4, 50, 5) * 1e6, 20);
  near(naturalFrequency(2.5e-4, 1000), 2000, 1e-6);
  near(capBridgeOut(4, 2e-6, 0.5e-6), 0.5);
});
