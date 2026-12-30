// A07: block-diagram helpers and every number that appears on the sheet.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { series, parallel, feedback, integratorStep, motorSignals, electricalPart, mechanicalPart, speedTransfer } from '../js/physics/blocks.js';
import { EXAMPLE_MOTOR as P, stepMotor, steadyState, speedGain } from '../js/physics/dcmotor.js';
import chapter from '../js/chapters/a07.js';

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} should be ${b} ± ${tol}`);
const quizzes = chapter.blocks.filter((b) => b.type === 'quiz').flatMap((b) => b.questions);

test('wiring rules with the numbers of the table', () => {
  assert.equal(series(4, 5), 20);
  assert.equal(parallel(4, 5), 9);
  near(feedback(40, 0.1), 8);
  assert.throws(() => feedback(-1, 1), RangeError);
});

test('worked loop: the check with X = 1 closes', () => {
  const Y = feedback(40, 0.1);
  near(0.1 * Y, 0.8);
  near(1 - 0.1 * Y, 0.2);
  near(40 * (1 - 0.1 * Y), Y);
});

test('integrator: climbs, holds, falls, stays inside the limit', () => {
  const run = (y0, x, seconds, limit) => {
    let y = y0;
    for (let k = 0; k < seconds * 100; k++) y = integratorStep(y, x, 0.01, limit);
    return y;
  };
  near(run(0, 1, 3), 3);
  near(run(3, 0, 2), 3);
  near(run(3, -1, 1), 2);
  assert.equal(run(0, 1, 20, 5), 5);
  assert.equal(run(0, -1, 20, 5), -5);
  assert.equal(integratorStep(1.5, 1, 0), 1.5);
});

test('motor signals: switch-on instant and both balances', () => {
  const s0 = motorSignals({ i: 0, w: 0 }, { U: 12, Ml: 0 }, P);
  assert.equal(s0.uL, 12);
  near(s0.dI, 30000, 1e-6);
  assert.equal(s0.dW, 0);
  const s = motorSignals({ i: 1, w: 100 }, { U: 12, Ml: 0.01 }, P);
  near(s.uL + s.uR + s.uI, 12);
  near(s.mB + s.mF + 0.01, s.mM);
  near(s.dW, s.mB / P.J);
});

test('motor signals are the derivatives that stepMotor integrates', () => {
  const state = { i: 0.5, w: 200, phi: 0 };
  const input = { U: 10, Ml: 0.005 };
  const dt = 1e-9;
  const next = stepMotor(state, input, P, dt);
  const s = motorSignals(state, input, P);
  near((next.i - state.i) / dt / s.dI, 1, 1e-3);
  near((next.w - state.w) / dt / s.dW, 1, 1e-3);
});

test('steady state: both summing points deliver zero; numbers of the prompts', () => {
  const idle = steadyState(P, 12, 0);
  near(idle.i, 0.061, 5e-4);
  near(idle.w, 487, 0.5);
  const loaded = steadyState(P, 12, 0.02);
  near(loaded.i, 0.873, 5e-4);
  near(loaded.w, 318, 0.5);
  const s = motorSignals(loaded, { U: 12, Ml: 0.02 }, P);
  near(s.uL, 0);
  near(s.mB, 0);
});

test('after switch-on the current peaks and falls while the back-EMF grows', () => {
  let state = { i: 0, w: 0, phi: 0 };
  const currents = [];
  for (let k = 0; k < 400; k++) { state = stepMotor(state, { U: 12, Ml: 0 }, P, 0.0005); currents.push(state.i); }
  assert.ok(Math.max(...currents) > 2);
  near(state.i, 0.061, 2e-3);
  near(state.w, 487, 2);
});

test('inner loops reduce to 1/(sL + R) and 1/(sJ + C_r)', () => {
  for (const s of [1, 40, 1000]) {
    near(feedback(1 / (s * P.L), P.R), electricalPart(P, s));
    near(feedback(1 / (s * P.J), P.Cr) / mechanicalPart(P, s), 1);
  }
});

test('Ω(s)/U(s): diagram equals the final fraction, s = 0 gives 40.6 and 487 rad/s', () => {
  for (const s of [0, 10, 500]) {
    const direct = P.km / ((s * P.L + P.R) * (s * P.J + P.Cr) + P.ke * P.km);
    near(speedTransfer(P, s) / direct, 1);
  }
  near(P.R * P.Cr, 0.000015, 1e-12);
  near(P.ke * P.km, 0.000576, 1e-12);
  near(P.R * P.Cr + P.ke * P.km, 0.000591, 1e-12);
  near(speedTransfer(P, 0), 40.609, 5e-4);
  near(speedTransfer(P, 0), speedGain(P));
  near(speedTransfer(P, 0) * 12, 487, 0.5);
});

test('quiz answers', () => {
  const numeric = quizzes.filter((q) => !q.options).map((q) => q.answer);
  assert.deepEqual(numeric.length, 2);
  near(numeric[0], integratorStep(0, 0.5, 4));
  near(numeric[1], feedback(50, 0.06));
});

test('the slow motion factor in the hint matches the steps of the animation', () => {
  const def = chapter.blocks.filter((b) => b.type === 'anim').map((b) => b.def);
  assert.deepEqual(def.map((d) => d.id), ['a07-integrator', 'a07-build']);
  assert.ok(def[1].hint.en.includes('80 times'));
});
