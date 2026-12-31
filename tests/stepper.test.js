// Physics and every number of sheet A12 (stepper motor).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/physics/stepper.js';

const RAD = Math.PI / 180;
const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b} ± ${tol}`);
const P = S.STEPPER_DEMO;

/** Run the demo motor: rate(t) in steps/s for T seconds, then one second of rest. */
function drive(mode, rate, Ml, T = 6, dir = 1) {
  const at = (k) => S.equilibriumAngle(mode, k, P.pr);
  const h = 1e-3, stepDeg = mode === 'half' ? 9 : 18;
  let s = { theta: at(0) * RAD, w: 0 }, index = 0, phase = 0;
  for (let k = 0; k < (T + 1) / h; k++) {
    if (k * h < T) phase += rate(k * h) * h;
    if (phase >= 1) { phase -= 1; index += dir; }
    s = S.stepStepper(s, { target: at(index) * RAD, factor: S.holdingFactor(...S.phaseCurrents(mode, index)), Ml }, P, h);
  }
  const angle = s.theta / RAD;
  return { index, angle: angle - at(0), lost: S.lostSteps(at(index), angle, P.pr, stepDeg), diff: S.stepDifference(at(index), angle, P.pr, stepDeg, true) };
}

test('step angle, steps per turn, speed and step rate', () => {
  near(S.stepAngle(200), 1.8);
  near(S.stepsPerRev(1.8), 200);
  near(S.fullStepAngle(P.pr), 18);
  near(S.fullStepAngle(50), 1.8); // 50 rotor teeth: the usual hybrid motor
  near(S.speedFromStepRate(1000, 1.8), 5);
  near(S.speedFromStepRate(1000, 1.8) * 60, 300);
  near(S.stepRateForSpeed(5, 1.8), 1000);
  // worked example
  near(90 / 1.8, 50); near(50 / 0.25, 200);
  near(S.speedFromStepRate(200, 1.8), 1);
  near(S.stepRateForSpeed(600 / 60, 1.8), 2000);
  // quiz
  near(S.speedFromStepRate(800, 0.9), 2); near(S.speedFromStepRate(800, 0.9) * 60, 120);
});

test('switching table: order, wrapping and copies', () => {
  const show = (mode) => Array.from({ length: S.STEP_SEQUENCES[mode].length }, (_, k) => S.phaseCurrents(mode, k));
  assert.deepEqual(show('wave'), [[1, 0], [0, 1], [-1, 0], [0, -1]]);
  assert.deepEqual(show('full'), [[1, 1], [-1, 1], [-1, -1], [1, -1]]);
  assert.equal(show('half').length, 8);
  assert.deepEqual(S.phaseCurrents('full', -1), [1, -1]);
  assert.deepEqual(S.phaseCurrents('half', 9), [1, 1]);
  S.phaseCurrents('full', 0)[0] = 99;
  assert.deepEqual(S.phaseCurrents('full', 0), [1, 1]);
});

test('rest positions agree with the field angle; half steps are half as large', () => {
  for (const [mode, size] of [['wave', 18], ['full', 18], ['half', 9]]) {
    for (let k = -9; k < 10; k++) {
      near(S.equilibriumAngle(mode, k + 1, P.pr) - S.equilibriumAngle(mode, k, P.pr), size);
      const gap = S.equilibriumAngle(mode, k, P.pr) * P.pr - S.fieldAngleDeg(...S.phaseCurrents(mode, k));
      near(Math.cos(gap * RAD), 1);
    }
  }
});

test('torque: two phases 100 %, one phase 71 %, spring-like around the target', () => {
  near(S.holdingFactor(1, 1), 1); near(S.holdingFactor(0, -1), 0.71, 0.003); near(S.holdingFactor(0, 0), 0);
  near(S.stepperTorque(0, 0, 0.4, 5), 0);
  near(S.stepperTorque(0, 18, 0.4, 5), 0.4); // a full step away: the largest pull
  assert.ok(S.stepperTorque(5, 0, 0.4, 5) < 0 && S.stepperTorque(-5, 0, 0.4, 5) > 0);
});

test('brake: stops and holds, never reverses', () => {
  near(S.brakedSpeed(0, 0.1, 0.2, 1, 0.01), 0);
  near(S.brakedSpeed(0, 0.3, 0.2, 1, 0.01), 0.001);
  near(S.brakedSpeed(0, -0.3, 0.2, 1, 0.01), -0.001);
  near(S.brakedSpeed(0.001, 0, 0.2, 1, 0.01), 0);
  near(S.brakedSpeed(1, 0, 0.2, 1, 0.01), 0.998);
});

test('one step rings: about 4 Hz, overshoot to about 26°, then rest at 18°', () => {
  near(S.stepperRingHz(P), 4, 0.05);
  let s = { theta: 0, w: 0 }, top = 0;
  for (let k = 0; k < 3000; k++) {
    s = S.stepStepper(s, { target: 18 * RAD, factor: 1, Ml: 0 }, P, 1e-3);
    top = Math.max(top, s.theta / RAD);
  }
  near(top, 26, 0.6); near(s.theta / RAD, 18, 0.01);
  const same = S.stepStepper(s, { target: 0, factor: 1, Ml: 0 }, P, 0);
  assert.deepEqual(same, s); assert.notEqual(same, s);
});

test('steps are kept at a low rate and lost above a certain rate', () => {
  for (const mode of ['wave', 'full', 'half']) {
    for (const f of [0.5, 2, 4, 10]) {
      const r = drive(mode, () => f, 0);
      assert.equal(r.lost, 0, `${mode} at ${f}`); assert.equal(r.diff, 0);
      near(r.angle, r.index * (mode === 'half' ? 9 : 18), 0.5);
    }
  }
  assert.equal(drive('full', () => 22, 0).lost, 0);
  const fast = drive('full', () => 30, 0);
  assert.ok(fast.lost > 0); assert.equal(fast.lost % 4, 0); assert.equal(fast.diff, fast.lost);
  assert.ok(drive('full', () => 30, 0, 6, -1).lost < 0); // other direction: negative
});

test('a ramp from 10 to 30 steps/s keeps every step', () => {
  assert.equal(drive('full', (t) => Math.min(30, 10 + 5 * t), 0, 10).lost, 0);
});

test('steps are lost above a certain load', () => {
  assert.equal(drive('full', () => 2, 0.2).diff, 0); // half the holding torque: the rule of thumb
  assert.ok(drive('full', () => 2, 0.35).lost > 0);
  const stuck = drive('full', () => 2, 0.45);
  near(stuck.angle, 0, 0.01); assert.equal(stuck.diff, stuck.index);
});

test('lost steps and displayed difference', () => {
  assert.equal(S.lostSteps(100, 90, 5, 18), 0);
  assert.equal(S.lostSteps(90, 18, 5, 18), 4);
  assert.equal(S.lostSteps(90, 18, 5, 9), 8);
  assert.equal(S.stepDifference(18, 0, 5, 18, false), 0); // still on its way
  assert.equal(S.stepDifference(18, 0, 5, 18, true), 1); // stuck
  assert.equal(S.stepDifference(54, 0, 5, 18, true), 3);
  assert.equal(S.stepDifference(18, 8, 5, 18, true), 0); // friction lag
  assert.equal(S.stepDifference(82, 0, 5, 18, true), 4); // one pitch behind plus friction lag
});

test('data sheet: rated voltage, time constant, current rise', () => {
  const N = S.NEMA17;
  near(S.windingVoltage(N.R, N.I), 2.55);
  near(S.windingTimeConstant(N.L, N.R) * 1e3, 1.87, 0.005);
  near(1 - Math.exp(-1), 0.63, 0.005);
  near(S.currentRiseTime(24, N.I, N.R, N.L) * 1e3, 0.21, 0.005);
  near(1 - Math.exp(-1e-3 / S.windingTimeConstant(N.L, N.R)), 0.41, 0.01); // after one step at 1000/s
  near(S.stepsPerRev(N.stepAngleDeg), 200); near(N.MH, P.MH); near(N.MH / 20, 0.02);
});
