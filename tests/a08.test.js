// A08: p-q formula, first-order lag, Bode numbers, and every number that appears on the sheet.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pqRoots, poleTimeConstant, speedAt, currentAt, timeToSpeed } from '../js/physics/lag.js';
import { lagFraction, lagResponse, motorSecondOrder, motorStep, currentDriven } from '../js/physics/design.js';
import { EXAMPLE_MOTOR as P, poles, speedGain, steadyState, timeConstants, inductanceNegligible } from '../js/physics/dcmotor.js';
import { overshootOf, polymul, polyadd, pt1Step } from '../js/physics/lti.js';
import chapter from '../js/chapters/a08.js';

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} should be ${b} ± ${tol}`);
const quizzes = chapter.blocks.filter((b) => b.type === 'quiz').flatMap((b) => b.questions);
const DEN = P.ke * P.km + P.Cr * P.R;
const p = P.R / P.L + P.Cr / P.J;
const q = DEN / (P.J * P.L);
const TAU = timeConstants(P).tau;
const K = speedGain(P);

test('what is left of e^(−t/τ), and the table of pole positions', () => {
  near(Math.exp(-1), 0.368, 5e-4);
  near(Math.exp(-3), 0.050, 5e-4);
  near(Math.exp(-5), 0.007, 5e-4);
  near(poleTimeConstant(-4), 0.25);
  near(Math.exp(-4), 0.018, 5e-4);
  near(Math.exp(4), 55, 0.5);
  assert.throws(() => poleTimeConstant(4), RangeError);
});

test('standard form: multiplying out and dividing by J·L', () => {
  const den = polyadd(polymul([P.L, P.R], [P.J, P.Cr]), [P.ke * P.km]);
  const jl = P.J * P.L;
  near(den[0] / jl, 1);
  near(den[1] / jl, p, 1e-6);
  near(den[2] / jl, q, 1e-6);
  near(P.km / jl, 20e6, 1e-3);
});

test('p-q formula: the small exercise', () => {
  const r = pqRoots(5, 4);
  assert.deepEqual(r, { half: 2.5, square: 6.25, radicand: 2.25, root: 1.5, s1: -1, s2: -4 });
  assert.throws(() => pqRoots(1, 4), RangeError);
});

test('p-q formula: every intermediate number of the motor example', () => {
  near(P.R / P.L, 12500, 1e-6);
  near(P.Cr / P.J, 1);
  near(p, 12501, 1e-6);
  near(P.ke * P.km, 0.000576, 1e-12);
  near(P.Cr * P.R, 0.000015, 1e-12);
  near(DEN, 0.000591, 1e-12);
  near(P.J * P.L, 1.2e-9, 1e-18);
  near(q, 492500, 1e-6);
  const r = pqRoots(p, q);
  near(r.half, 6250.5, 1e-6);
  near(r.square, 39068750.25, 1e-3);
  near(r.radicand, 38576250.25, 1e-3);
  near(r.root, 6210.978, 5e-4);
  near(r.s1, -39.522, 5e-4);
  near(r.s2, -12461.478, 5e-4);
  near(r.s1 + r.s2, -p, 1e-6);
  const [fast, slow] = poles(P);
  near(fast[0], r.s2, 1e-6);
  near(slow[0], r.s1, 1e-6);
  near(-r.half + 6200, -50.5, 1e-6); // the rounding trap
});

test('time constants of the two poles', () => {
  const { s1, s2 } = pqRoots(p, q);
  const slow = poleTimeConstant(s1), fast = poleTimeConstant(s2);
  near(slow, 0.0253, 5e-5);
  near(fast, 80.2e-6, 5e-8);
  near(5 * fast, 0.4e-3, 5e-6);
  near(5 * slow, 0.127, 6e-4);
  near(slow / fast, 315, 0.5);
});

test('animation 1: poles meet near 32 mH, 11 % overshoot at 100 mH, J moves mostly the slow pole', () => {
  assert.equal(poles({ ...P, L: 0.032 })[0][1], 0);
  assert.ok(poles({ ...P, L: 0.033 })[0][1] !== 0);
  near(overshootOf(motorSecondOrder({ ...P, L: 0.1 }).D), 0.11, 5e-3);
  const [fast, slow] = poles({ ...P, J: 2 * P.J });
  const [fast0, slow0] = poles(P);
  assert.ok(Math.abs(fast[0] / fast0[0] - 1) < 0.01);
  assert.ok(Math.abs(slow[0] / slow0[0] - 1) > 0.45);
});

test('without L: K, τ, pole and rule of thumb', () => {
  near(K, 40.609, 5e-4);
  near(P.J * P.R, 0.000015, 1e-12);
  near(TAU, 0.02538, 5e-6);
  near(-1 / TAU, -39.4, 1e-6);
  assert.ok(inductanceNegligible(P));
  near((100 * P.Cr) / P.J, 100);
  const big = { ...P, L: 0.04 };
  near(big.R / big.L, 125);
  assert.ok(inductanceNegligible(big) && poles(big)[0][1] !== 0); // the rule is met, the poles are complex
});

test('second-order form: same K, same poles, step response agrees with the lag', () => {
  const m = motorSecondOrder(P);
  near(m.K, K);
  near(m.w0 ** 2, q, 1e-6);
  near(2 * m.D * m.w0, p, 1e-6);
  assert.ok(m.D > 1);
  assert.equal(motorStep(P, 0), 0);
  near(motorStep(P, 1), K, 1e-6);
  for (const t of [0.01, 0.025, 0.05, 0.1]) near(motorStep(P, t), pt1Step(K, TAU, t), 0.005 * K);
});

test('step response table at 12 V', () => {
  near(K * 12, 487.3, 0.05);
  const rows = [[0, 0, 0, 0, 2400], [1, 25.4, 63.2, 308, 921], [2, 50.8, 86.5, 421, 377], [3, 76.1, 95.0, 463, 177], [5, 126.9, 99.3, 484, 77]];
  for (const [n, ms, percent, w, mA] of rows) {
    near(n * TAU * 1000, ms, 0.051);
    near(lagFraction(n) * 100, percent, 0.051);
    near(speedAt(P, 12, n * TAU), w, 0.5);
    near(currentAt(P, 12, n * TAU) * 1000, mA, 0.5);
  }
  const end = steadyState(P, 12);
  near(end.w, 487, 0.5);
  near(end.i * 1000, 61, 0.5);
  near(P.ke * speedAt(P, 12, TAU), 7.39, 5e-3);
  near(currentAt(P, 12, TAU), 0.92, 5e-3);
});

test('worked example: 10 ms, and the time to 400 rad/s', () => {
  near(10 / 25.38, 0.394, 5e-4);
  near(Math.exp(-0.394), 0.674, 5e-4);
  near(487.3 * 0.326, 159, 0.5);
  near(speedAt(P, 12, 0.01), 159, 0.5);
  near(P.ke * speedAt(P, 12, 0.01), 3.8, 0.05);
  near(currentAt(P, 12, 0.01), 1.64, 5e-3);
  near(400 / (K * 12), 0.8208, 5e-5);
  near(Math.log(0.1792), -1.719, 5e-4);
  near(25.38 * 1.719, 43.6, 0.05);
  near(timeToSpeed(P, 12, 400), 0.0436, 5e-5);
  near(speedAt(P, 12, timeToSpeed(P, 12, 400)), 400, 1e-9);
  near(Math.log(0.5), -0.693, 5e-4);
  near(timeToSpeed(P, 12, K * 6), 0.0176, 5e-5);
  assert.throws(() => timeToSpeed(P, 12, 500), RangeError);
});

test('current-driven motor', () => {
  const c = currentDriven(P);
  near(c.K, 8000, 1e-6);
  near(c.tau, 1);
  near(P.km / P.J, 8000, 1e-6);
  near(c.K * 0.01, 80, 1e-6);
  near(c.tau / TAU, 39, 0.5);
});

test('decibels and angular frequency', () => {
  const db = (a) => 20 * Math.log10(a);
  near(db(10), 20);
  near(db(1), 0);
  near(1 / Math.SQRT2, 0.707, 5e-4);
  near(db(1 / Math.SQRT2), -3, 0.02);
  near(db(0.5), -6, 0.03);
  near(db(0.1), -20);
  near(2 * Math.PI * 10, 62.8, 0.05);
});

test('frequency response: table and worked numbers', () => {
  for (const [x, ratio, dB, deg] of [[0.1, 0.995, 0, -5.7], [1, 0.707, -3, -45], [10, 0.1, -20, -84.3], [100, 0.01, -40, -89.4]]) {
    const g = lagResponse(TAU, x / TAU);
    near(g.ratio, ratio, 5.1e-4);
    near(g.db, dB, 0.05);
    near(g.deg, deg, 0.05);
  }
  near(100 * TAU, 2.538, 5e-4);
  near(2.538 ** 2 + 1, 7.44, 5e-3);
  near(Math.sqrt(7.44), 2.728, 5e-4);
  const g = lagResponse(TAU, 100);
  near(g.ratio, 0.367, 5e-4);
  near(g.db, -8.7, 0.05);
  near(g.deg, -68.5, 0.05);
  near(K * g.ratio, 14.9, 0.05);
});

test('quiz answers', () => {
  assert.equal(quizzes.length, 4);
  const r = pqRoots(7, 10);
  assert.deepEqual([r.half, r.square, r.root, r.s1, r.s2], [3.5, 12.25, 1.5, -2, -5]);
  near(quizzes[0].answer, poleTimeConstant(r.s1));
  assert.equal(quizzes[1].correct, 1);
  near(K * 6, 244, 0.5);
  near(lagFraction(2), 0.865, 5e-4);
  near(quizzes[2].answer, speedAt(P, 6, 2 * TAU), 0.5);
  near(quizzes[3].answer, 1 / 0.02);
});
