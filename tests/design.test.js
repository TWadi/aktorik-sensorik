// A09 (and helpers used by A08): controller design functions, cross-checked against the
// simulations in lti.js, and every number that appears on sheet A09.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as d from '../js/physics/design.js';
import { EXAMPLE_MOTOR as P, speedGain, timeConstants, stepMotor, steadyState } from '../js/physics/dcmotor.js';
import { piStep, pStep } from '../js/physics/control.js';
import { simulateTF, stepInfo, margins, closeLoop, freqResponse, pt2Step, overshootOf, polymul } from '../js/physics/lti.js';
import chapter from '../js/chapters/a09.js';

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} should be ${b} ± ${tol}`);
const deg = Math.PI / 180;
const K = speedGain(P), TAU = timeConstants(P).tau;
const one = () => 1;
const GAINS = [[0.063, 0.01], [0.005, 0.002], [0.3, 0.002], [0.3, 0.1], [0.042, 0.008]];

// ---------------------------------------------------------------- first-order lag and motor

test('lag: fraction and frequency response', () => {
  assert.equal(d.lagFraction(0), 0);
  near(d.lagFraction(1), 0.632, 5e-4); // "63 %" on the sheet
  for (const w of [0, 1, 40, 5000]) {
    const g = freqResponse([1], [TAU, 1], w), r = d.lagResponse(TAU, w);
    near(r.ratio, g.mag); near(r.db, 20 * Math.log10(g.mag)); near(r.deg, g.phase / deg);
  }
});

test('motor as second-order system agrees with the full motor model', () => {
  const m = d.motorSecondOrder(P);
  near(m.K, K);
  let s = { i: 0, w: 0, phi: 0 };
  const h = 1e-6;
  for (let k = 1; k <= 60000; k++) {
    s = stepMotor(s, { U: 1, Ml: 0 }, P, h);
    if (k % 10000 === 0) near(d.motorStep(P, k * h), s.w, 1e-2);
  }
});

test('current-driven motor: gain and time constant', () => {
  const c = d.currentDriven(P);
  near(c.K, 8000, 1e-6); near(c.tau, 1);
});

// ---------------------------------------------------------------- speed loop

test('P controller: remaining error equals the simulated one', () => {
  for (const VR of [0.05, 0.2, 1]) {
    const { num, den } = closeLoop([K * VR], [TAU, 1]);
    const y = simulateTF(num, den, one, 0.4, 5e-5).y.at(-1);
    near(d.pSteadyError(K, VR), 1 - y, 1e-6);
  }
});

test('piLoop, piOpenLoop: same closed-loop denominator as closeLoop', () => {
  for (const [VR, TN] of GAINS) {
    const L = d.piOpenLoop(K, TAU, VR, TN);
    const { den } = closeLoop(L.num, L.den);
    const { w0, D } = d.piLoop(K, TAU, VR, TN);
    near(den[1] / den[0], 2 * D * w0, 1e-6);
    near(den[2] / den[0] / w0 ** 2, 1);
    const w = 70, g = freqResponse(L.num, L.den, w);
    const pi = freqResponse([VR * TN, VR], [TN, 0], w), pl = freqResponse([K], [TAU, 1], w);
    near(g.mag, pi.mag * pl.mag, 1e-9);
  }
});

test('piByCoefficients is the inverse of piLoop and refuses impossible wishes', () => {
  for (const [D, w0] of [[0.7, 100], [1, 60], [0.5, 300]]) {
    const { VR, TN } = d.piByCoefficients(K, TAU, D, w0);
    const loop = d.piLoop(K, TAU, VR, TN);
    near(loop.D, D); near(loop.w0, w0, 1e-7);
  }
  assert.equal(d.piByCoefficients(K, TAU, 0.7, 20), null);
});

test('piMargin agrees with the numerical margins and with piByPhaseMargin', () => {
  for (const [VR, TN] of GAINS) {
    const L = d.piOpenLoop(K, TAU, VR, TN), a = d.piMargin(K, TAU, VR, TN), b = margins(L.num, L.den);
    near(a.wc / b.wc, 1, 1e-3); near(a.pm, b.pm, 0.05);
  }
  for (const [wc, pm] of [[100, 60], [200, 45], [50, 70]]) {
    const r = d.piByPhaseMargin(K, TAU, wc, pm), m = d.piMargin(K, TAU, r.VR, r.TN);
    near(m.wc, wc, 1e-6); near(m.pm, pm, 1e-6);
  }
  assert.equal(d.piByPhaseMargin(K, TAU, 20, 175), null); // needs a phase lead
  assert.equal(d.piByPhaseMargin(K, TAU, 1000, 0), null); // needs less than −90°
});

test('marginClass thresholds', () => {
  assert.deepEqual([75, 60, 59.9, 40, 39.9].map(d.marginClass), ['good', 'good', 'fair', 'fair', 'poor']);
});

test('piClosedStep and piStepQuality agree with simulateTF', () => {
  assert.equal(d.piClosedStep(K, TAU, 0.06, 0.01, 0), 0);
  const critical = d.piByCoefficients(K, TAU, 1, 100);
  for (const [VR, TN] of [...GAINS, [critical.VR, critical.TN]]) {
    const L = d.piOpenLoop(K, TAU, VR, TN), T = closeLoop(L.num, L.den);
    const sim = simulateTF(T.num, T.den, one, 0.6, 2e-5);
    for (const k of [50, 500, 2000, 10000]) near(d.piClosedStep(K, TAU, VR, TN, sim.t[k]), sim.y[k], 1e-6);
    const q = d.piStepQuality(K, TAU, VR, TN), i = stepInfo(sim.t, sim.y, 1);
    near(q.overshoot, i.overshoot, 1e-3); near(q.tRise, i.tRise, 1e-4);
  }
});

test('stepMeter: measures, does not mutate, ignores a zero step', () => {
  const m0 = d.stepMeter(100, 200, 1);
  const m = [[1.1, 105], [1.2, 112], [1.3, 195], [1.4, 220], [1.5, 200]].reduce((acc, [t, y]) => d.stepMeterPush(acc, t, y), m0);
  assert.equal(m0.t10, null);
  const r = d.stepMeterRead(m);
  near(r.overshoot, 0.2); near(r.tRise, 0.1); near(m.tPeak, 1.4);
  const down = d.stepMeterPush(d.stepMeter(200, 100, 0), 1, 90); // downward steps work too
  near(d.stepMeterRead(down).overshoot, 0.1);
  const zero = d.stepMeter(5, 5, 0);
  assert.equal(d.stepMeterPush(zero, 1, 9), zero);
  assert.deepEqual(d.stepMeterRead(zero), { overshoot: 0, tRise: null });
});

// ---------------------------------------------------------------- position loops

test('position plants: one integrator times the speed plant', () => {
  const v = d.positionPlantVoltage(P), i = d.positionPlant(P);
  const w = 200, full = polymul(polymul([P.L, P.R], [P.J, P.Cr]), [1]);
  full[2] += P.ke * P.km;
  near(freqResponse(v.num, v.den, w).mag, freqResponse([P.km], [...full, 0], w).mag, 1e-9);
  const c = d.currentDriven(P);
  near(freqResponse(i.num, i.den, w).mag, freqResponse([c.K], [c.tau, 1, 0], w).mag, 1e-9);
});

test('position loops: D and ω0, gain for a wished damping, simulation', () => {
  near(d.pPositionLoop(P, d.kpForDamping(P, 0.7)).D, 0.7);
  const { w0, D } = d.cascadeLoop(P, 0.02, 60);
  for (const [ctrl, loop] of [[{ kind: 'cascade', Kw: 0.02, Kphi: 60 }, { w0, D }], [{ kind: 'p', KP: 0.1 }, d.pPositionLoop(P, 0.1)]]) {
    let s = { i: 0, w: 0, phi: 0 };
    const h = 1e-5;
    for (let k = 1; k <= 5000; k++) {
      s = d.stepPositionLoop(s, ctrl, 1, P, h);
      if (k % 1000 === 0) near(s.phi, pt2Step(1, loop.w0, loop.D, k * h), 5e-3);
    }
  }
});

test('position current: limit; paused step returns a copy', () => {
  assert.deepEqual(d.positionCurrent({ kind: 'p', KP: 2 }, 3, 0, 1), { i: 1, limited: true });
  assert.deepEqual(d.positionCurrent({ kind: 'p', KP: 2 }, -0.25, 9), { i: -0.5, limited: false });
  near(d.positionCurrent({ kind: 'cascade', Kw: 0.1, Kphi: 10 }, 1, 4).i, 0.6);
  const s = { i: 1, w: 2, phi: 3 }, same = d.stepPositionLoop(s, { kind: 'p', KP: 1 }, 0, P, 0);
  assert.deepEqual(same, s); assert.notEqual(same, s);
});

// ---------------------------------------------------------------- numbers on the sheet

/** The loop of the animation (full motor, 0…12 V, standstill, step at t = 0; load from tLoad on). */
function animLoop({ VR = 0.063, TN = 0.01, to, integral = true, tLoad = Infinity, tEnd = 0.4 }) {
  const h = 1e-5;
  let s = { i: 0, w: 0, phi: 0 }, c = { integ: 0 }, m = d.stepMeter(0, to, 0), uMax = 0, dip = Infinity;
  for (let k = 0; k * h < tEnd; k++) {
    const t = k * h, e = to - s.w;
    let u;
    if (integral) { const o = piStep(c, e, { kp: VR, ti: TN, uMin: 0, uMax: 12 }, h); c = { integ: o.integ }; u = o.u; } else u = pStep(e, VR, 0, 12);
    s = stepMotor(s, { U: u, Ml: t >= tLoad ? 0.01 : 0 }, P, h);
    uMax = Math.max(uMax, u);
    if (t >= tLoad) dip = Math.min(dip, s.w); else m = d.stepMeterPush(m, t + h, s.w);
  }
  return { ...d.stepMeterRead(m), peak: m.peak, w: s.w, uMax, dip };
}

test('try-it numbers of the first animation', () => {
  const small = animLoop({ to: 100, tLoad: 0.2 });
  near(small.tRise, 0.012, 3e-4); near(small.peak, 111, 0.6); near(small.dip, 85, 0.5); near(small.w, 100, 0.05);
  assert.ok(small.uMax < 7, 'the small step must stay below the limit');
  const large = animLoop({ to: 300 });
  assert.equal(large.uMax, 12); near(large.tRise, 0.02, 5e-4);
  near(animLoop({ to: 100, integral: false }).w, 72, 0.2);
  near(animLoop({ to: 100, integral: false, tLoad: 0.2 }).w, 48, 0.2);
  near(d.pSteadyError(K, 0.063), 0.28, 2e-3);
  near(animLoop({ to: 100, TN: 0.002 }).overshoot, 0.41, 5e-3);
  assert.equal(animLoop({ to: 100, TN: 0.05, tEnd: 0.15 }).overshoot, 0);
});

test('P controller section', () => {
  near(K, 40.609, 5e-4); near(TAU, 0.025381, 5e-7);
  near(100 / K, 2.46, 5e-3);
  near(steadyState(P, 100 / K).w, 100, 1e-6);
  near(0.05 * K, 2.03, 5e-3); near(d.pSteadyError(K, 0.05), 0.33, 5e-3);
  near(0.2 * K, 8.12, 5e-3); near(d.pSteadyError(K, 0.2), 0.11, 5e-3);
  near(K, 40.6, 0.05); near(d.pSteadyError(K, 1), 0.024, 5e-4);
});

test('PI section: integral example and other forms', () => {
  const o = piStep({ integ: 0.19 }, 20, { kp: 1, ti: 0.01 }, 5e-4); // area 0.2 rad after 10 ms
  near(o.integ, 0.2); near(o.integ / 0.01, 20);
  const { VR, TN } = d.piByCoefficients(K, TAU, 0.7, 100);
  near(VR / TN, 6.25, 5e-3);
  const w = 37, a = freqResponse([VR * TN, VR], [TN, 0], w), b = freqResponse([VR, VR / TN], [1, 0], w);
  const V = VR / TN, c = freqResponse([V * TN, V], [1, 0], w);
  near(a.re, b.re); near(a.im, b.im); near(a.re, c.re); near(a.im, c.im);
});

test('damping table', () => {
  near(overshootOf(0.3), 0.37, 5e-3); near(overshootOf(0.5), 0.16, 5e-3); near(overshootOf(0.7), 0.046, 5e-4);
  assert.equal(overshootOf(1), 0);
});

test('coefficient comparison: main example, every step', () => {
  near(140 * 0.025381, 3.553, 5e-4);
  const { VR, TN } = d.piByCoefficients(K, TAU, 0.7, 100);
  near(K * VR, 2.553, 5e-4); near(VR, 0.0629, 5e-5); near(TN, 0.01006, 5e-6); near(TAU * 1e4, 253.81, 5e-3);
  near(3.553 / 0.025381, 140, 0.05); near(2.553 / (0.025381 * 0.01006), 10000, 5);
  near(-1 / TN, -99.4, 0.05);
  near(d.piStepQuality(K, TAU, VR, TN).overshoot, 0.114, 5e-4);
  const calm = d.piByCoefficients(K, TAU, 1, 100);
  near(d.piStepQuality(K, TAU, calm.VR, calm.TN).overshoot, 0.043, 5e-4); near(calm.VR, 0.1, 5e-4);
});

test('coefficient comparison: second example', () => {
  const { VR, TN } = d.piByCoefficients(25, 0.04, 0.8, 60);
  near(2 * 0.8 * 60, 96); near(96 * 0.04, 3.84); near(25 * VR, 2.84);
  near(VR, 0.1136); near(TN, 0.0197, 5e-5); near(TN, 0.01972, 5e-6); near(VR / TN, 5.76);
  near(0.04 * 3600, 144); near(2.84 / (0.04 * 0.01972), 3600, 1);
});

test('Bode recipe: every step', () => {
  const r = d.piByPhaseMargin(K, TAU, 100, 60);
  near(100 * TAU, 2.5381, 5e-5); near(r.phiS, -68.5, 0.05); near(r.phiPI, -51.5, 0.05);
  near(Math.tan(38.5 * deg), 0.795, 5e-4); near(r.TN, 0.00795, 5e-6);
  const rootS = Math.sqrt(1 + (100 * TAU) ** 2), rootR = Math.sqrt(1 + (100 * r.TN) ** 2);
  near(rootS, 2.728, 5e-4); near(rootR, 1.278, 5e-4); near(r.VR, 0.0418, 5e-5);
  const gR = freqResponse([r.VR * r.TN, r.VR], [r.TN, 0], 100), gS = freqResponse([K], [TAU, 1], 100);
  near(gR.mag, 0.0672, 5e-5); near(gS.mag, 14.89, 5e-3); near(gR.mag * gS.mag, 1);
  near(gR.phase / deg + gS.phase / deg, -120, 1e-6);
  const read = d.piMargin(K, TAU, 0.042, 0.008); // slider values in "try it"
  near(read.wc, 100, 1); near(read.pm, 60, 0.5);
});

test('rules of thumb', () => {
  near(1.44 / 0.015, 96); near(69 - 106 * 0.1, 58.4);
  const r = d.piByPhaseMargin(K, TAU, 100, 60), q = d.piStepQuality(K, TAU, r.VR, r.TN);
  near(q.tRise, 0.0141, 5e-5); near(1.44 / 100, 0.0144); near(q.overshoot, 0.157, 5e-4); near((69 - 60) / 106, 0.085, 5e-4);
});

test('quiz answers', () => {
  const [pErr, vr, tn, more] = chapter.blocks.filter((b) => b.type === 'quiz').flatMap((b) => b.questions);
  near(pErr.answer, 100 * d.pSteadyError(40.6, 0.1), 0.05);
  const c = d.piByCoefficients(20, 0.05, 0.7, 40);
  near(vr.answer, c.VR); near(c.TN, 0.0225);
  near(tn.answer, (1000 * Math.tan(45 * deg)) / 100);
  assert.equal(more.correct, 0);
  assert.ok(d.piMargin(K, TAU, 0.063, 0.005).pm < d.piMargin(K, TAU, 0.063, 0.01).pm);
});
