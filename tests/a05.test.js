// Sheet a05: every number in the texts, examples and quiz answers, plus js/physics/motorline.js.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXAMPLE_MOTOR as P, steadyState, noLoadSpeed, noLoadCurrent, stallTorque, stallCurrent, loadTorqueAt, powerAt, maxPower, speedOfMaxPower, toRpm, fromRpm } from '../js/physics/dcmotor.js';
import { operatingPoint, requiredVoltage, isReachable, speedOfMaxEfficiency, keFromSpeedConstant } from '../js/physics/motorline.js';
import chapter from '../js/chapters/a05.js';

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);
const D0 = P.ke * P.km + P.Cr * P.R;

test('denominator and slope', () => {
  near(D0, 0.000591, 1e-12);
  near(D0 / P.R, 0.0001182, 1e-12);
  near((D0 / P.R) * 100 * 1000, 11.8, 0.05);
});

test('operating point at 12 V, 10 mNm', () => {
  const s = steadyState(P, 12, 0.01);
  near(P.km * 12 - P.R * 0.01, 0.238, 1e-9);
  near(P.Cr * 12 + P.ke * 0.01, 0.000276, 1e-12);
  near(s.w, 403, 0.5);
  near(s.i, 0.467, 0.0005);
  near(5 * 0.467 + 0.024 * 403, 12, 0.01);
  const q = powerAt(P, 12, s.w);
  near(q.pel, 5.60, 0.005); near(q.pmech, 4.03, 0.005); near(q.pel - q.pmech, 1.6, 0.05);
  near(q.pheat, 1.1, 0.05); near(q.pfric, 0.5, 0.05); near(q.eta, 0.72, 0.005);
});

test('ends of the line at 12 V, 9 V and with 10 Ω', () => {
  near(noLoadSpeed(P, 12), 487, 0.5); near(stallTorque(P, 12), 0.0576, 1e-9);
  near(stallCurrent(P, 12), 2.4, 1e-9); near(noLoadCurrent(P, 12), 0.061, 0.0005);
  const ratio = stallCurrent(P, 12) / noLoadCurrent(P, 12);
  assert.ok(ratio > 39 && ratio < 40);
  near(noLoadSpeed(P, 9), 365, 0.5); near(stallTorque(P, 9), 0.0432, 1e-9);
  const P10 = { ...P, R: 10 };
  near(noLoadSpeed(P10, 12), 475, 0.5); near(stallTorque(P10, 12), 0.0288, 1e-9);
  near(((P.ke * P.km + P.Cr * 10) / 10) * 1e5, 6.1, 0.05);
});

test('requirement 300 rad/s, 15 mNm', () => {
  near(0.0001182 * 300, 0.03546, 1e-9);
  near(loadTorqueAt(P, 12, 300), 0.02214, 1e-9);
  near(D0 * 300 + P.R * 0.015, 0.2523, 1e-9);
  const U = requiredVoltage(P, 300, 0.015);
  near(U, 10.5, 0.05);
  near(steadyState(P, U, 0.015).w, 300, 1e-6);
  assert.equal(isReachable(P, 12, 300, 0.015), true);
  assert.equal(isReachable(P, 12, 300, 0.03), false);
  assert.equal(isReachable(P, 12, 550, 0), false);
});

test('operatingPoint covers the stalled motor', () => {
  assert.deepEqual(operatingPoint(P, 12, 0.06), { i: 2.4, w: 0, stalled: true });
  const run = operatingPoint(P, 12, 0.02);
  assert.equal(run.stalled, false);
  near(run.w, 318, 0.5);
  near(stallTorque({ ...P, R: 2 }, 12), 0.144, 1e-9); // still fits on the 150 mNm axis
});

test('largest power and best efficiency at 12 V', () => {
  near(P.km ** 2 * 144, 0.0829, 0.00005); near(4 * 5 * D0, 0.01182, 1e-9);
  near(maxPower(P, 12), 7.0, 0.05); near((stallTorque(P, 12) * noLoadSpeed(P, 12)) / 4, maxPower(P, 12), 1e-9);
  near(speedOfMaxPower(P, 12), 244, 0.5);
  near(powerAt(P, 12, speedOfMaxPower(P, 12)).eta, 0.475, 0.0005);
  // numeric search confirms the closed form
  const w0 = noLoadSpeed(P, 12);
  let best = { w: 0, eta: 0 };
  for (let k = 0; k < 20000; k++) { const w = (w0 * k) / 20000, { eta } = powerAt(P, 12, w); if (eta > best.eta) best = { w, eta }; }
  near(best.w, speedOfMaxEfficiency(P, 12), 0.1);
  near(best.w, 420, 0.5); near(best.eta, 0.725, 0.0005); near(best.w / w0, 0.86, 0.005);
});

test('numbers in the power prompts', () => {
  const q = powerAt(P, 12, 0.86 * noLoadSpeed(P, 12));
  near(q.eta, 0.725, 0.0005); near(q.pmech, 3.4, 0.05);
  const s = powerAt(P, 12, 0);
  near(s.pel, 28.8, 1e-9); near(s.pheat, 28.8, 1e-9);
  const a = powerAt(P, 12, 0.65 * noLoadSpeed(P, 12)), b = powerAt(P, 6, 0.65 * noLoadSpeed(P, 6));
  ['pel', 'pmech', 'pheat', 'pfric'].forEach((k) => near(a[k] / b[k], 4, 1e-9));
  near(a.eta, b.eta, 1e-12);
});

test('worked example 12 V, 20 mNm', () => {
  const s = steadyState(P, 12, 0.02), q = powerAt(P, 12, s.w);
  near(P.Cr * 12 + P.ke * 0.02, 0.000516, 1e-12); near(P.km * 12 - P.R * 0.02, 0.188, 1e-9);
  near(s.i, 0.873, 0.0005); near(s.w, 318, 0.5); near(toRpm(s.w), 3038, 0.5);
  near(q.pel, 10.48, 0.005); near(q.pmech, 6.36, 0.005); near(q.eta, 0.61, 0.005);
  near(q.pheat, 3.81, 0.005); near(q.pfric, 0.30, 0.005);
  near(q.pmech + q.pheat + q.pfric, q.pel, 1e-9);
});

test('data sheet conversions', () => {
  near(keFromSpeedConstant(398), 0.024, 0.00005);
  near(fromRpm(3000), 314, 0.5);
});

test('quiz answers', () => {
  const [stall, ke, point, peak] = chapter.blocks.find((b) => b.type === 'quiz').questions;
  near(stall.answer, stallTorque(P, 9) * 1000, 1e-9);
  near(ke.answer, keFromSpeedConstant(250), 0.00005);
  near(loadTorqueAt(P, 12, 250) * 1000, 28.1, 0.051);
  assert.equal(isReachable(P, 12, 250, 0.03), false);
  assert.equal(point.correct, 0);
  near(peak.answer, speedOfMaxPower(P, 9), 0.05);
});
