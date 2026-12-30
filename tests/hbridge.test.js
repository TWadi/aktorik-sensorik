// H-bridge: switch states, current paths, slopes, coasting, two-point control, and every number
// that sheet a06 prints.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXAMPLE_MOTOR as P, stepCurrentDriven } from '../js/physics/dcmotor.js';
import {
  EXAMPLE_BRIDGE as B, PRESETS, bridgeState, legsOf, bridgePath, conduction, motorVoltage, currentSlope,
  torqueFromCurrent, holdSpeedLimit, stepBridge, hysteresisSwitch, hysteresisMeter, stepHysteresis,
} from '../js/physics/hbridge.js';
import a06 from '../js/chapters/a06.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || 'value'}: ${a} vs ${b} (±${tol})`);
const REST = { i: 0, w: 0, phi: 0 };
const run = (s, input, T, n) => { let x = s; for (let k = 0; k < n; k++) x = stepBridge(x, input, P, B, T / n); return x; };

// ---------------------------------------------------------------- states and paths
test('bridgeState classifies all 16 switch patterns', () => {
  Object.entries(PRESETS).forEach(([name, sw]) => assert.equal(bridgeState(sw).mode, name));
  const count = {};
  for (let k = 0; k < 16; k++) {
    const bs = bridgeState({ LH: !!(k & 1), RH: !!(k & 2), LL: !!(k & 4), RL: !!(k & 8) });
    count[bs.mode] = (count[bs.mode] || 0) + 1;
    if (bs.mode === 'shoot') assert.deepEqual(bs.legs, { left: 'Z', right: 'Z' }, 'shoot-through must not conduct');
  }
  assert.deepEqual(count, { off: 1, single: 4, forward: 1, reverse: 1, brake: 2, shoot: 7 });
});

test('legsOf: names, patterns and unknown names', () => {
  assert.deepEqual(legsOf('forward'), { left: 'H', right: 'L' });
  assert.deepEqual(legsOf('reverse'), { left: 'L', right: 'H' });
  assert.deepEqual(legsOf('brake'), { left: 'L', right: 'L' });
  assert.deepEqual(legsOf('shoot'), { left: 'Z', right: 'Z' });
  assert.deepEqual(legsOf({ left: 'H', right: 'Z' }), { left: 'H', right: 'Z' });
});

test('bridgePath: diodes, voltages and shunt direction', () => {
  const plus = bridgePath(legsOf('off'), 1), minus = bridgePath(legsOf('off'), -1);
  assert.deepEqual([plus.left, plus.right], [{ level: 'L', via: 'diode' }, { level: 'H', via: 'diode' }]);
  assert.deepEqual([minus.left, minus.right], [{ level: 'H', via: 'diode' }, { level: 'L', via: 'diode' }]);
  near(plus.V0, -13.4, 1e-12); near(minus.V0, 13.4, 1e-12);
  assert.equal(plus.shunt, -1); // fed back: up through the shunt
  assert.equal(bridgePath(legsOf('forward'), 1).shunt, 1);
  assert.equal(bridgePath(legsOf('reverse'), -1).shunt, -1); // −1 · negative current = downwards
  assert.equal(bridgePath(legsOf('brake'), -1).shunt, 0);
  near(bridgePath(legsOf('forward'), 1).Rext, 0.2, 1e-12);
  near(bridgePath(legsOf('brake'), 1).Rext, 0.1, 1e-12);
});

test('conduction: keeps the direction, blocks at zero, closed switches always conduct', () => {
  assert.equal(conduction(legsOf('off'), 0.4, 0).dir, 1);
  assert.equal(conduction(legsOf('off'), -0.4, 0).dir, -1);
  assert.equal(conduction(legsOf('off'), 0, 11.7).path, null);
  assert.equal(conduction(legsOf('off'), 0, 14).dir, -1); // faster than U_H + 2·U_D: feeds back
  assert.equal(conduction(legsOf('forward'), 0, 0).dir, 1);
  assert.equal(conduction(legsOf('reverse'), 0, 0).dir, -1);
  assert.equal(conduction(legsOf('brake'), 0, 5).dir, -1);
  assert.ok(conduction(legsOf('brake'), 0, 0).path);
});

test('motorVoltage in every state', () => {
  near(motorVoltage('forward', 0.4), 12 - 0.2 * 0.4, 1e-12);
  near(motorVoltage('reverse', -0.4), -12 + 0.2 * 0.4, 1e-12);
  near(motorVoltage('brake', -2), 0.2, 1e-12);
  near(motorVoltage('off', 0.4), -13.4 - 0.04, 1e-12);
  near(motorVoltage('off', -0.4), 13.4 + 0.04, 1e-12);
  near(motorVoltage('off', 0, B, 7.3), 7.3, 1e-12); // floating terminals show the back-EMF
  near(motorVoltage({ left: 'Z', right: 'L' }, 0.4), -0.7 - 0.05 * 0.4, 1e-12);
});

// ---------------------------------------------------------------- trajectories
test('stepBridge follows a fine Euler integration (forward, off, reverse, brake)', () => {
  const plan = [['forward', 3e-3], ['off', 0.2e-3], ['reverse', 2e-3], ['brake', 2e-3]];
  let s = REST, e = { i: 0, w: 0 };
  const h = 2e-8;
  for (const [mode, T] of plan) {
    s = run(s, { mode, Ml: 1e-3 }, T, 7);
    for (let k = 0; k < Math.round(T / h); k++) {
      let i = e.i + h * currentSlope(mode, e.i, e.w, P, B);
      if (mode === 'off' && i * e.i <= 0) i = 0;
      e = { i, w: e.w + (h * (P.km * e.i - P.Cr * e.w - 1e-3)) / P.J };
    }
    near(s.i, e.i, 2e-3, `${mode} i`); near(s.w, e.w, 0.05, `${mode} w`);
  }
});

test('all off: the current reaches zero, stays there, the motor coasts', () => {
  const s0 = { i: 0.4, w: 0, phi: 0 };
  const t0 = (0.0004 / 5.1) * Math.log(1 + (0.4 * 5.1) / 13.4);
  assert.ok(run(s0, { mode: 'off' }, t0 * 0.98, 1).i > 0);
  assert.equal(run(s0, { mode: 'off' }, t0 * 1.02, 1).i, 0);
  const c = stepBridge({ i: 0, w: 400, phi: 0 }, { mode: 'off' }, P, B, 0.5);
  assert.equal(c.i, 0);
  near(c.w, stepCurrentDriven({ i: 0, w: 400, phi: 0 }, { i: 0, Ml: 0 }, P, 0.5).w, 1e-9);
  near(c.w, 400 * Math.exp(-0.5), 1e-6);
});

test('directions: reverse is the mirror image, shoot-through drives nothing, dt = 0 changes nothing', () => {
  const f = run(REST, { mode: 'forward' }, 0.02, 20), r = run(REST, { mode: 'reverse' }, 0.02, 20);
  assert.ok(f.i > 0 && f.w > 0);
  near(r.i, -f.i, 1e-9); near(r.w, -f.w, 1e-6);
  assert.deepEqual(run(REST, { mode: 'shoot' }, 0.01, 5), REST);
  assert.deepEqual(stepBridge(f, { mode: 'off' }, P, B, 0), f);
});

test('brake and reverse from full speed: size and sign of the current, axis ranges of the animation', () => {
  const full = run(REST, { mode: 'forward' }, 0.5, 200);
  assert.ok(full.w > 470 && full.w < 500);
  const min = (mode) => { let s = full, m = 0; for (let k = 0; k < 400; k++) { s = stepBridge(s, { mode }, P, B, 2e-6); m = Math.min(m, s.i); } return m; };
  assert.ok(min('brake') < -2 && min('brake') > -2.5);
  assert.ok(min('reverse') < -4 && min('reverse') > -5);
  assert.ok(run(full, { mode: 'brake' }, 0.1, 50).w < 20, 'braking is fast');
  assert.ok(run(full, { mode: 'off' }, 0.1, 50).w > 400, 'coasting is slow');
});

test('a braked motor turned by a load generates from the first step on', () => {
  const one = stepBridge(REST, { mode: 'brake', Ml: 5e-3 }, P, B, 0.02);
  const many = run(REST, { mode: 'brake', Ml: 5e-3 }, 0.02, 400);
  near(one.i, many.i, 1e-6); near(one.w, many.w, 1e-6);
});

// ---------------------------------------------------------------- two-point control
test('hysteresisSwitch', () => {
  assert.equal(hysteresisSwitch(true, 0.45, 0.4, 0.05), false);
  assert.equal(hysteresisSwitch(false, 0.34, 0.4, 0.05), true);
  assert.equal(hysteresisSwitch(true, 0.4, 0.4, 0.05), true);
  assert.equal(hysteresisSwitch(false, 0.4, 0.4, 0.05), false);
  assert.equal(hysteresisSwitch(false, 0, 0.1, 0.2), true); // lower limit never below zero
});

const hyst = (input, T, n, s0 = { ...REST, on: false }) => {
  let s = s0;
  for (let k = 0; k < n; k++) s = stepHysteresis(s, input, P, B, T / n);
  return s;
};

test('stepHysteresis: stays inside the band, right mean, right frequency', () => {
  const input = { iSet: 0.4, band: 0.05 };
  let s = hyst(input, 60e-6, 30);
  for (let k = 0; k < 200; k++) {
    s = stepHysteresis(s, input, P, B, 1e-6);
    assert.ok(s.iMin >= 0.35 - 1e-9 && s.iMax <= 0.45 + 1e-9);
  }
  const m = hysteresisMeter(s);
  near(m.iMean, 0.4, 2e-3);
  // text: "about 150000 times per second" at standstill
  const up = (0.1 / currentSlope('forward', 0.4, 0, P)), down = 0.1 / -currentSlope('off', 0.4, 0, P);
  near(m.f, 1 / (up + down), 0.01 * m.f);
  near(m.f, 150000, 3000);
});

test('stepHysteresis agrees with a brute-force simulation and does not depend on the step size', () => {
  const input = { iSet: 0.4, band: 0.05 };
  const a = hyst(input, 2e-3, 1), b = hyst(input, 2e-3, 1111);
  near(a.w, b.w, 1e-3);
  let e = { i: 0, w: 0 }, on = false;
  const h = 5e-9;
  for (let k = 0; k < 2e-3 / h; k++) {
    on = hysteresisSwitch(on, e.i, 0.4, 0.05);
    e = { i: e.i + h * currentSlope(on ? 'forward' : 'off', e.i, e.w, P, B), w: e.w + (h * (P.km * e.i - P.Cr * e.w)) / P.J };
  }
  near(a.w, e.w, 0.02);
});

test('stepHysteresis: corners are the switching instants', () => {
  const s = stepHysteresis({ ...REST, on: false }, { iSet: 0.4, band: 0.05 }, P, B, 40e-6, { corners: true });
  assert.deepEqual(s.corners[0], [0, 0, true]);
  s.corners.slice(1).forEach(([t, i, on]) => { near(i, on ? 0.35 : 0.45, 1e-9); assert.ok(t > 0 && t < 40e-6); });
  assert.ok(s.corners.length >= 7, 'several zig-zags fit into the short window');
  assert.ok(s.switchOns >= 4 && s.duty > 0.5 && s.duty < 1);
});

test('stepHysteresis: the first rise from zero is not counted as a cycle', () => {
  let s = { ...REST, on: false };
  while (!(s.period > 0)) s = stepHysteresis(s, { iSet: 0.4, band: 0.05 }, P, B, 1e-6);
  near(hysteresisMeter(s).iMean, 0.4, 2e-3);
});

test('run-up: nearly constant acceleration, then the voltage limit', () => {
  const input = { iSet: 0.4, band: 0.05 };
  const mid = hyst(input, 0.05, 50);
  assert.ok(mid.switchOns > 0 && mid.duty < 1);
  near(mid.w, stepCurrentDriven(REST, { i: 0.4, Ml: 0 }, P, 0.05).w, 1);
  const end = hyst(input, 0.4, 400);
  assert.ok(end.w > holdSpeedLimit(P, 0.4));
  assert.equal(end.duty, 1);
  assert.ok(end.i < 0.35);
  assert.deepEqual(hysteresisMeter(end), { iMean: end.i, f: 0 });
});

test('a load above the motor torque keeps the motor at rest', () => {
  assert.equal(hyst({ iSet: 0.4, band: 0.05, Ml: 0.010, passiveLoad: true }, 0.01, 10).w, 0);
  assert.ok(hyst({ iSet: 0.4, band: 0.05, Ml: 0.009, passiveLoad: true }, 0.01, 10).w > 0);
});

// ---------------------------------------------------------------- numbers printed on the sheet
test('numbers in the texts and examples of a06', () => {
  const Rsum = 2 * B.RdsOn + P.R + B.Rshunt;
  near(Rsum, 5.2, 1e-12);
  near(P.R + B.Rshunt, 5.1, 1e-12);
  near(B.Rshunt * 0.4, 0.04, 1e-12);
  near(currentSlope('forward', 0, 0, P), 30000, 1e-6);
  near(currentSlope('off', 1e-6, 0, P), -33500, 0.1);
  near(Rsum * 0.4, 2.08, 1e-12);
  near(B.UH - Rsum * 0.4, 9.92, 1e-12);
  near(currentSlope('forward', 0.4, 0, P), 24800, 1e-6);
  near(B.UH + 2 * B.UD, 13.4, 1e-12);
  near(5.1 * 0.4, 2.04, 1e-12);
  near(13.4 + 2.04, 15.44, 1e-12);
  near(currentSlope('off', 0.4, 0, P), -38600, 1e-6);
  near(38600 / 24800, 1.56, 0.005);
  near((30000 + 24800) / 2, 27400, 1e-9);
  near(0.4 / 27400, 14.6e-6, 0.05e-6);
  near(-(P.L / Rsum) * Math.log(1 - (0.4 * Rsum) / B.UH), 14.6e-6, 0.1e-6); // exact solution
  near(torqueFromCurrent(P, 0.4), 0.0096, 1e-12);
  near(torqueFromCurrent(P, 0.4) / P.J, 3200, 1e-6);
  near(3200 * 0.1, 320, 1e-9);
  near(holdSpeedLimit(P, 0.4), 413, 0.5);
  near(currentSlope('forward', 0.4, holdSpeedLimit(P, 0.4), P), 0, 1e-6);
});

test('quiz answers of a06', () => {
  const qs = a06.blocks.find((b) => b.type === 'quiz').questions;
  assert.deepEqual([PRESETS.reverse.RH, PRESETS.reverse.LL], [true, true]);
  assert.match(qs[0].options.de[qs[0].correct], /T_\{RH\}.*T_\{LL\}/);
  assert.equal(bridgeState({ LH: true, LL: true, RH: false, RL: false }).mode, 'shoot');
  assert.equal(qs[1].correct, 2);
  near(torqueFromCurrent(P, 0.25) * 1000, qs[2].answer, 1e-9);
  near(P.ke * 200, 4.8, 1e-12);
  near(currentSlope('forward', 0, 200, P) / 1000, qs[3].answer, 1e-9);
});
