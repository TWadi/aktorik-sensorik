// Physics and numbers of sheet A11 (BLDC motor).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../js/physics/bldc.js';
import chapter from '../js/chapters/a11.js';

const RAD = Math.PI / 180;
const P = B.BLDC_DEMO;
const SECTORS = [0, 1, 2, 3, 4, 5];
const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);
const same = (a, b) => near(B.leadAngle(a, b), 0, 1e-6); // equal modulo 360°

/** Run the motor with Hall commutation; returns the final state, step count and lead range. */
function runHall({ U, Ml = 0, phi = 0.2, T = 0.1, dt = 5e-5, par = P }) {
  let s = { phi, w: 0 }, sector = -1, changes = 0, tail = 0, lo = 999, hi = -999;
  const n = Math.round(T / dt);
  for (let k = 0; k < n; k++) {
    const th = (par.p * s.phi) / RAD;
    const next = B.sectorFromHall(B.hallCode(th));
    if (next !== sector) { changes += sector >= 0 && k > n / 2 ? 1 : 0; sector = next; }
    const lead = B.leadAngle(B.statorAngle(sector), th);
    lo = Math.min(lo, lead); hi = Math.max(hi, lead);
    s = B.stepBldc(s, { U, Ml, fieldDeg: B.statorAngle(sector) }, par, dt);
    if (k >= n / 2) tail += s.w / (n / 2);
  }
  return { ...s, rate: changes / (T / 2), mean: tail, lo, hi };
}

test('commutation table: one plus, one minus, one off; the chapter shows the same table', () => {
  assert.deepEqual(B.PHASES.map((X) => B.COMMUTATION.map((r) => r[X])), [[1, 1, 0, -1, -1, 0], [-1, 0, 1, 1, 0, -1], [0, -1, -1, 0, 1, 1]]);
  SECTORS.forEach((s) => {
    const st = B.phaseStates(s);
    assert.deepEqual(Object.values(st).sort(), [-1, 0, 1].sort());
    assert.equal(st[B.offPhase(s)], 0);
  });
  assert.deepEqual(B.phaseStates(-1), B.phaseStates(5));
  assert.deepEqual(SECTORS.map(B.offPhase), ['C', 'B', 'A', 'C', 'B', 'A']);
  // row B is row A shifted by two steps, row C by four
  SECTORS.forEach((s) => {
    assert.equal(B.phaseStates(s + 2).B, B.phaseStates(s).A);
    assert.equal(B.phaseStates(s + 4).C, B.phaseStates(s).A);
  });
  const [comm, hall] = chapter.blocks.filter((b) => b.type === 'table');
  const sign = { 1: '+', 0: '0', '-1': '−' };
  assert.deepEqual(comm.rows, B.PHASES.map((X) => [X, ...B.COMMUTATION.map((r) => sign[r[X]])]));
  assert.deepEqual(hall.rows.map((r) => r.slice(1)), [0, 1, 2].map((k) => SECTORS.map((s) => String(B.hallCode(s * 60 + 30)[k]))));
});

test('Hall sensors: six distinct codes, half a turn high, position matches', () => {
  const codes = SECTORS.map((s) => B.hallCode(s * 60 + 30).join(''));
  assert.deepEqual(codes, ['101', '100', '110', '010', '011', '001']);
  for (let d = 0.5; d < 360; d++) {
    const code = B.hallCode(d);
    assert.equal(B.sectorFromHall(code), B.sectorOf(d));
    B.HALL_POS_DEG.forEach((pos, k) => assert.equal(code[k] === 1, Math.abs(B.leadAngle(pos, d)) < 90));
  }
  [0, 1, 2].forEach((k) => assert.equal(Array.from({ length: 360 }, (_, d) => B.hallCode(d + 0.5)[k]).reduce((a, b) => a + b), 180));
  assert.equal(B.sectorFromHall([0, 0, 0]), -1);
  assert.equal(B.sectorFromHall([1, 1, 1]), -1);
  const sixty = SECTORS.map((s) => B.hallCode(s * 60 + 30, 60).join(''));
  assert.equal(new Set(sixty).size, 6);
  assert.ok(sixty.includes('000') && sixty.includes('111'));
});

test('sectors, field direction and lead angle', () => {
  assert.deepEqual([0, 59.9, 60, 359.9, 360, -1, -1e-15].map(B.sectorOf), [0, 0, 1, 5, 0, 5, 0]);
  SECTORS.forEach((s) => {
    const x = B.PHASES.reduce((v, X) => v + B.phaseStates(s)[X] * Math.cos(B.PHASE_AXIS_DEG[X] * RAD), 0);
    const y = B.PHASES.reduce((v, X) => v + B.phaseStates(s)[X] * Math.sin(B.PHASE_AXIS_DEG[X] * RAD), 0);
    same(Math.atan2(y, x) / RAD, B.statorAngle(s));
    near(B.leadAngle(B.statorAngle(s + 1), B.statorAngle(s)), 60);
    near(B.leadAngle(B.statorAngle(s), s * 60), 120);
    near(B.leadAngle(B.statorAngle(s), s * 60 + 60), 60);
  });
  near(B.leadAngle(10, 350), 20);
  near(B.leadAngle(350, 10), -20);
});

test('torque: positive in every step, sum of phases equals √3·sin(lead), 87 % at the edges', () => {
  near(B.alignTorque(90), 1);
  near(B.alignTorque(60), 0.87, 0.005);
  near(B.alignTorque(120), 0.87, 0.005);
  for (let d = 0; d < 360; d += 1) {
    const s = B.sectorOf(d), sum = B.phaseTorqueSum(s, d);
    assert.ok(sum >= 1.5 - 1e-9);
    near(sum, Math.sqrt(3) * B.alignTorque(B.leadAngle(B.statorAngle(s), d)));
    B.PHASES.forEach((X) => near(B.backEmfShape(X, d), Math.sin((B.PHASE_AXIS_DEG[X] - d) * RAD)));
  }
});

test('back-EMF: offsets 120° apart, off phase crosses zero in the middle of the step', () => {
  near(B.BEMF_OFFSET_DEG.B - B.BEMF_OFFSET_DEG.A, 120);
  near(B.BEMF_OFFSET_DEG.C - B.BEMF_OFFSET_DEG.B, 120);
  near(B.BEMF_OFFSET_DEG.A, -30); // step 1 starts 30° after the zero crossing of A
  SECTORS.forEach((s) => {
    const z = B.zeroCrossingAngle(s), X = B.offPhase(s);
    near(z, 60 * s + 30);
    near(B.backEmfShape(X, z), 0);
    assert.ok(B.backEmfShape(X, z - 20) * B.backEmfShape(X, z + 20) < 0);
  });
});

test('current and torque: power balance', () => {
  near(B.bldcCurrent(12, 0, 90, P), 2.4);
  const i = B.bldcCurrent(9, 150, 80, P), M = B.bldcTorque(i, 80, P);
  near(9 * i, 2 * P.R * i * i + M * 150, 1e-12);
  near(M, P.km * i * B.phaseTorqueSum(0, 40), 1e-12);
});

test('simulation: turns by itself from every position, lead 60…120°, mean speed agrees', () => {
  for (let d = 0; d < 360; d += 15) assert.ok(runHall({ U: 9, phi: d * RAD }).mean > 100);
  const r = runHall({ U: 9 });
  assert.ok(r.lo >= 57 && r.hi <= 120.001, `lead ${r.lo}…${r.hi}`);
  [[12, 0], [9, 0], [12, 0.02], [6, 0.005]].forEach(([U, Ml]) => {
    const w = B.bldcMeanSpeed(U, Ml, P);
    near(runHall({ U, Ml }).mean / w, 1, 0.03);
  });
  assert.equal(B.bldcMeanSpeed(3, 0.04, P), 0);
  const blocked = runHall({ U: 3, Ml: 0.04 });
  assert.equal(blocked.w, 0);
  near(blocked.phi, 0.2);
  assert.ok(runHall({ U: 9, par: { ...P, p: 2 } }).mean > 50);
  const paused = B.stepBldc({ phi: 1, w: 2 }, { U: 9, Ml: 0, fieldDeg: 120 }, P, 0);
  assert.equal(paused.phi, 1);
  assert.equal(paused.w, 2);
});

test('animation: at most three visible steps per second at full voltage', () => {
  const { rate } = runHall({ U: 12, T: 0.2 });
  assert.ok(rate / B.SLOW_MOTION < 3 && rate / B.SLOW_MOTION > 1.5, `rate ${rate}`);
  assert.equal(B.SLOW_MOTION, 100);
  assert.ok(0.1 * B.commutationsPerRev(4) < 3); // a11-poles: 0.1 turns per second
});

test('without commutation the rotor swings to the field and stops; the next step pulls it on by 60°', () => {
  let s = { phi: 0.2, w: 0 };
  const settle = (fieldDeg) => {
    let reversed = false;
    for (let k = 0; k < 2400; k++) { s = B.stepBldc(s, { U: 9, Ml: 0, fieldDeg }, P, 5e-5); reversed ||= s.w < 0; }
    return reversed;
  };
  assert.ok(settle(120), 'should overshoot');
  near(s.phi / RAD, 120, 1);
  near(s.w, 0, 1);
  settle(180);
  near(s.phi / RAD, 180, 1);
});

test('brakedSpeed: holds, slows down, never reverses', () => {
  assert.equal(B.brakedSpeed(0, 0.01, 0.02, 1e-6, 1e-4), 0);
  near(B.brakedSpeed(0, 0.03, 0.02, 1e-6, 1e-4), 1);
  near(B.brakedSpeed(0, -0.03, 0.02, 1e-6, 1e-4), -1);
  near(B.brakedSpeed(5, 0, 0.02, 1e-6, 1e-4), 3);
  assert.equal(B.brakedSpeed(1, 0, 0.02, 1e-6, 1e-4), 0);
  assert.equal(B.brakedSpeed(5, 0.1, -1, 1e-6, 0), 5);
});

test('numbers in texts, examples and quiz', () => {
  near(B.electricalAngle(123, 2), 246);
  assert.equal(B.commutationsPerRev(2), 12);
  assert.equal(360 / B.commutationsPerRev(2), 30);
  assert.equal(360 / B.commutationsPerRev(4), 15);
  assert.equal(B.commutationsPerRev(4), 24);
  near(B.commutationRate(4, 3000 / 60), 1200);
  near(1000 / 1200, 0.83, 0.005);
  near(B.electricalFrequency(4, 50), 200);
  // one phase
  near(0.014 * 200, 2.8);
  near(2.5 * 1 + 2.8, 5.3);
  // torque in the middle of step 1, θ counted from the zero crossing of A
  const mA = 0.014 * Math.sin(60 * RAD), mB = 0.014 * -1 * Math.sin((60 - 120) * RAD);
  near(mA, 0.0121, 5e-5);
  near(mB, 0.0121, 5e-5);
  near(mA + mB, 0.0242, 6e-5);
  near(mA + mB, 0.014 * B.phaseTorqueSum(0, 30));
  // acceleration
  near(24.2 - 4.2 - 10, 10);
  near(0.01 / 5e-6, 2000, 1e-6);
  const { questions } = chapter.blocks.find((b) => b.type === 'quiz');
  assert.equal(questions[0].answer, B.commutationsPerRev(7));
  near(questions[1].answer, B.commutationRate(3, 6000 / 60));
  assert.deepEqual([B.phaseStates(2), B.phaseStates(3)], [{ A: 0, B: 1, C: -1 }, { A: -1, B: 1, C: 0 }]);
  assert.equal(questions[2].correct, 1);
  assert.equal(questions[3].correct, 2);
});
