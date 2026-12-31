// A10: position-loop helpers and every number that appears on the sheet.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXAMPLE_MOTOR as P } from '../js/physics/dcmotor.js';
import { positionPlant, positionPlantVoltage, pPositionLoop, kpForDamping, cascadeLoop, positionCurrent } from '../js/physics/design.js';
import { overshootOf } from '../js/physics/lti.js';
import {
  toDeg, toRad, designCascade, calmTime, errorGain, loadError, runPosition, motionPhase, cascadeSignals,
  dialAngle, shortestTurn, angleRange, pickScale,
} from '../js/physics/poscontrol.js';
import { mountMock } from './helpers/mock-stage.js';
import { animsOf } from './helpers/chapters.js';
import chapter from '../js/chapters/a10.js';

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} should be ${b} ± ${tol}`);
const quizzes = chapter.blocks.filter((b) => b.type === 'quiz').flatMap((b) => b.questions);
const pCtrl = (KP) => ({ kind: 'p', KP });
const cascade = (Kw, Kphi) => ({ kind: 'cascade', Kw, Kphi });
const REST = { i: 0, w: 0, phi: 0 };

/** Move from 0 to `deg` and measure: peak angle, first arrival, last time outside ±5 %, largest current. */
function move(ctrl, deg, o = { iMax: 1 }, tEnd = 20) {
  const set = toRad(deg), dt = 0.001;
  let state = REST, peak = 0, first = null, calm = 0, iTop = 0;
  for (let k = 1; k <= tEnd / dt; k++) {
    const r = runPosition(state, ctrl, set, P, dt, o);
    state = r.state;
    peak = Math.max(peak, state.phi);
    iTop = Math.max(iTop, Math.abs(r.iPeak));
    if (first === null && state.phi >= set) first = k * dt;
    if (Math.abs(state.phi - set) > 0.05 * set) calm = k * dt;
  }
  return { peakDeg: toDeg(peak), overshoot: peak / set - 1, first, calm, iTop, end: state };
}

test('plant numbers: 8000 rad/(s²·A), 1 1/s, third order with a voltage input', () => {
  near(P.km / P.J, 8000, 1e-6);
  near(P.Cr / P.J, 1);
  const { num, den } = positionPlant(P);
  near(num[0], 8000, 1e-6);
  assert.deepEqual(den, [1, 1, 0]);
  assert.equal(positionPlantVoltage(P).den.length - 1, 3);
  near(2 * 10 / (2 * Math.PI), 3.18, 0.01); // 20 rad: a little more than three turns
});

test('P controller: first example current', () => {
  near(toRad(90), 1.571, 5e-4);
  near(positionCurrent(pCtrl(0.0125), toRad(90), 0).i, 0.0196, 5e-5);
  near(0.0125 * 8000, 100);
});

test('P controller: design for D = 0.5 and the table', () => {
  near(kpForDamping(P, 0.5), 1.25e-4, 1e-12);
  const rows = [[1.25e-4, 1, 0.5, 16, 2.4, 0.05], [0.002, 4, 0.125, 67, 0.43, 0.005], [0.0125, 10, 0.05, 85, 0.16, 0.005]];
  for (const [KP, w0, D, os, first, tol] of rows) {
    const loop = pPositionLoop(P, KP);
    near(loop.w0, w0, 1e-9);
    near(loop.D, D, 1e-9);
    near(100 * overshootOf(D), os, 0.5);
    near(calmTime(loop), 6, 1e-9);
    const m = move(pCtrl(KP), 90);
    near(100 * m.overshoot, os, 1);
    near(m.first, first, tol);
    assert.ok(m.calm > 5 && m.calm < 6.3, `calm after ${m.calm} s`);
    near(toDeg(m.end.phi), 90, 0.1); // no remaining error
  }
  near(move(pCtrl(0.0125), 90).peakDeg, 167, 0.6);
});

test('cascade from the animation: 12.6 rad/s, D = 0.67, calm after about 0.4 s', () => {
  const loop = cascadeLoop(P, 0.002, 10);
  near(8000 * 0.002, 16);
  near(loop.w0 ** 2, 160, 1e-6);
  near(loop.w0, 12.65, 0.005);
  near(2 * loop.D * loop.w0, 17, 1e-9);
  near(loop.D, 0.67, 0.005);
  near(calmTime(loop), 0.35, 0.005);
  near(100 * overshootOf(loop.D), 6, 0.5);
  const m = move(cascade(0.002, 10), 90);
  near(m.peakDeg, 95, 0.5);
  near(m.calm, 0.4, 0.05);
  near(m.iTop, 0.031, 5e-4);
  near(toDeg(m.end.phi), 90, 1e-3);
});

test('cascade brakes before the target; the P controller does not', () => {
  near(positionCurrent(cascade(0.002, 10), 0.5, 8).i, -0.006, 1e-12);
  assert.ok(positionCurrent(pCtrl(0.0125), 0.5, 8).i > 0);
  assert.equal(motionPhase({ i: -0.006, w: 8 }, 0.5), 'brake');
  assert.equal(motionPhase({ i: 0.01, w: 8 }, 0.5), 'drive');
  assert.equal(motionPhase({ i: -0.01, w: -8 }, -0.5), 'drive');
  assert.equal(motionPhase({ i: 0, w: 0 }, 0), 'rest');
});

test('inner gain: weak overshoots, strong does not', () => {
  assert.ok(move(cascade(5e-4, 10), 90).overshoot > 0.2);
  assert.ok(cascadeLoop(P, 0.01, 10).D > 1);
  assert.ok(move(cascade(0.01, 10), 90).overshoot < 1e-3);
});

test('design example D = 0.7, 15 rad/s', () => {
  const { Kw, Kphi } = designCascade(P, 0.7, 15);
  near(2 * 0.7 * 15 * P.J, 63e-6, 1e-12);
  near(Kw, 0.0025, 1e-12);
  near(225 * P.J, 675e-6, 1e-12);
  near(P.km * Kw, 60e-6, 1e-12);
  near(Kphi, 11.25, 1e-9);
  const loop = cascadeLoop(P, Kw, Kphi);
  near(loop.w0, 15, 1e-9);
  near(loop.D, 0.7, 1e-9);
  near(move(cascade(Kw, Kphi), 90).overshoot, overshootOf(0.7), 0.005);
});

test('load of 0.02 mNm: 3.8° with P, 2.4° with the cascade, also in the simulation', () => {
  const Ml = 0.02e-3;
  near((Ml / P.km) * 1000, 0.833, 5e-4);
  near(loadError(P, pCtrl(0.0125), Ml), 0.067, 5e-4);
  for (const [ctrl, deg] of [[pCtrl(0.0125), 3.8], [cascade(0.002, 10), 2.4]]) {
    near(toDeg(loadError(P, ctrl, Ml)), deg, 0.05);
    near(90 - toDeg(move(ctrl, 90, { iMax: 1, Ml }).end.phi), deg, 0.05);
  }
  near(errorGain(cascade(0.002, 10)), 0.02);
});

test('current limit: 1.57 A asked, 1 A delivered', () => {
  near(positionCurrent(cascade(0.05, 20), toRad(90), 0).i, 1.57, 0.005);
  assert.deepEqual(positionCurrent(cascade(0.05, 20), toRad(90), 0, 1), { i: 1, limited: true });
  near(move(cascade(0.05, 20), 90).iTop, 1);
});

test('push: 0.3 mNm for 50 ms moves the P loop further than the cascade', () => {
  const push = (ctrl) => {
    let s = runPosition(REST, ctrl, 0, P, 0.05, { iMax: 1, Ml: -0.3e-3 }).state, top = s.phi;
    for (let k = 0; k < 2000; k++) { s = runPosition(s, ctrl, 0, P, 0.001, { iMax: 1 }).state; top = Math.max(top, s.phi); }
    return toDeg(top);
  };
  assert.ok(push(pCtrl(0.0125)) > 2 * push(cascade(0.002, 10)));
  assert.ok(push(cascade(0.002, 10)) > 5); // still visible
});

test('helpers: run, signals, dial, ranges', () => {
  assert.deepEqual(runPosition(REST, pCtrl(0.01), 1, P, 0), { state: REST, iPeak: 0 });
  const sig = cascadeSignals({ i: 0, w: 3, phi: 0.5 }, cascade(0.002, 10), 1);
  near(sig.e, 0.5); near(sig.wSet, 5); near(sig.ew, 2); near(sig.i, 0.004, 1e-12);
  near(dialAngle(100, 0, 100, 100), 0); near(dialAngle(200, 100, 100, 100), 90); near(dialAngle(0, 100, 100, 100), 270);
  near(shortestTurn(350, 10), 20); near(shortestTurn(10, 350), -20); near(shortestTurn(0, 90), 90);
  assert.deepEqual(angleRange([]), { lo: 0, hi: 360, ticks: [0, 90, 180, 270, 360] });
  const wide = angleRange([-300, 660]);
  assert.ok(wide.lo <= -300 && wide.hi >= 660 && wide.ticks.length <= 6);
  assert.equal(pickScale(19.6, [10, 20, 50]), 20);
  assert.equal(pickScale(-99, [10, 20, 50]), 50);
});

test('first animation: starts by itself, drag unwraps at 0°, presses outside the dial are ignored', () => {
  const m = mountMock(animsOf(chapter).find((d) => d.id === 'a10-position'), 'en');
  const target = m.sliders[0];
  let time = 0;
  const run = (n) => { for (let k = 0; k < n; k++) { time += 1 / 60; m.frame(1 / 60, time); } };
  run(50);
  assert.equal(target.value, 0);
  run(20);
  assert.equal(target.value, 90);
  const at = (deg, r = 90) => [173 + r * Math.sin(toRad(deg)), 205 - r * Math.cos(toRad(deg))];
  m.pointer.down(600, 100); m.pointer.move(620, 100, true); m.pointer.up(620, 100);
  assert.equal(target.value, 90);
  m.pointer.down(...at(30)); m.pointer.move(...at(10), true);
  assert.equal(target.value, 10);
  m.pointer.move(...at(340), true); // across the top: stays at the lower end, no jump to 340°
  assert.equal(target.value, 0);
  m.pointer.move(...at(20), true);
  assert.equal(target.value, 20);
  m.pointer.up(...at(20)); m.pointer.move(...at(200), false);
  assert.equal(target.value, 20);
});

test('quiz answers', () => {
  near(pPositionLoop(P, 0.002).w0, quizzes[0].answer, 1e-9);
  near(pPositionLoop(P, 0.008).D / pPositionLoop(P, 0.002).D, 0.5, 1e-9);
  near(designCascade(P, 0.5, 25).Kw, quizzes[2].answer, 1e-12);
});
